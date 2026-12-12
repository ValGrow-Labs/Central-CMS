import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { CredentialsError } from "@anthropic-ai/sdk";
import { serviceClient, websiteId } from "./helpers.mjs";
import { runAutomation } from "../../automation/run.ts";
import { DraftOutputError } from "../../automation/lib/claude.ts";

const db = serviceClient();
const SITE = "gulf-saas-review";
const token = () => randomUUID().slice(0, 8);

/** A feed of `count` fresh stories with distinct headlines and long summaries. */
function makeFeed(count, { summary = "Detail. ".repeat(40) } = {}) {
  const url = `https://feeds.test/${token()}.xml`;
  const items = Array.from({ length: count }, (_, i) => ({
    title: `Gulf software story ${token()} ${token()}`,
    link: `https://news.test/${token()}/story-${i}`,
    summary,
    pubDate: new Date(Date.now() - (i + 1) * 60_000).toUTCString(),
  }));
  return { url, items };
}

function rss(items) {
  const body = items
    .map(
      (i) =>
        `<item><title>${i.title}</title><link>${i.link}</link><description>${i.summary}</description><pubDate>${i.pubDate}</pubDate></item>`
    )
    .join("");
  return `<?xml version="1.0"?><rss version="2.0"><channel><title>T</title>${body}</channel></rss>`;
}

/** Serves the given feeds; every other URL is an article page (or a 404 when pages: false). */
function fakeWeb(feeds, { pages = true, failingFeeds = [], missingPages = [] } = {}) {
  return async (url) => {
    if (failingFeeds.includes(url)) return new Response("down", { status: 500 });
    const feed = feeds.find((f) => f.url === url);
    if (feed) return new Response(rss(feed.items), { headers: { "content-type": "application/rss+xml" } });
    if (!pages || missingPages.includes(url)) return new Response("missing", { status: 404 });
    return new Response(`<html><body><article><p>${"Plenty of facts here. ".repeat(40)}</p></article></body></html>`, {
      headers: { "content-type": "text/html" },
    });
  };
}

function sourcesFor(feeds, over = {}) {
  return {
    [SITE]: {
      topic: "B2B software in the Gulf",
      keywords: [],
      maxDraftsPerRun: 3,
      lookbackHours: 48,
      feeds: feeds.map((f) => ({ name: `Test feed ${f.url}`, url: f.url })),
      ...over,
    },
  };
}

function apiError(status, message) {
  return Object.assign(new Error(message), { status });
}

/**
 * A writer that records calls. `decide(input)` returns "draft", "off_topic", "bad_output"
 * (unusable model output), "overloaded" (529), "unauthorized" (401) or "no_credentials".
 */
function fakeWriter(decide = () => "draft") {
  const calls = [];
  const inputs = [];
  const writer = async (input) => {
    calls.push(input.item.url);
    inputs.push(input);
    const kind = decide(input);
    if (kind === "bad_output") throw new DraftOutputError("Claude returned output that is not JSON");
    if (kind === "overloaded") throw apiError(529, "Overloaded");
    if (kind === "unauthorized") throw apiError(401, "invalid x-api-key");
    if (kind === "no_credentials") throw new CredentialsError("Could not resolve authentication method.");
    if (kind === "off_topic") return { kind: "off_topic", reason: "not our topic" };
    if (kind === "duplicate") return { kind: "duplicate", reason: "same story" };
    return {
      kind: "draft",
      model: "fake-model",
      draft: {
        relevant: true,
        already_covered: false,
        reason: "",
        title: `Rewritten ${input.item.title}`,
        excerpt: "Excerpt.",
        content_html: "<p>Body</p>",
        seo_title: "",
        meta_description: "Meta",
        focus_keyword: "kw",
        category_slug: "funding-deals",
      },
    };
  };
  return { writer, calls, inputs };
}

async function run(feeds, writer, { opts = {}, over = {}, web, sources } = {}) {
  const lines = [];
  const summary = await runAutomation(
    { db, writer, fetchImpl: web ?? fakeWeb(feeds), log: (l) => lines.push(l), sources: sources ?? sourcesFor(feeds, over) },
    { dryRun: false, ...opts }
  );
  return { summary, lines, site: summary.sites.find((s) => s.slug === SITE) };
}

async function seenRows(urls) {
  const { data, error } = await db.from("automation_seen_items").select("source_url, outcome").in("source_url", urls);
  assert.equal(error, null);
  return data;
}

async function sourcesRows(urls) {
  const { data, error } = await db
    .from("article_sources")
    .select("source_url, source_title, is_primary, article:articles(id, status, generation_meta, website_id, category_id)")
    .in("source_url", urls);
  assert.equal(error, null);
  return data;
}

test("a run creates pending AI drafts with sources and seen rows", async () => {
  const feed = makeFeed(2);
  feed.items[0].link += "?utm_source=rss";
  const canonical = feed.items.map((i) => i.link.replace("?utm_source=rss", ""));
  const { writer } = fakeWriter();
  const { summary, site } = await run([feed], writer);

  assert.equal(summary.allFailed, false);
  assert.equal(site.fetched, 2);
  assert.equal(site.drafted, 2);

  const rows = await sourcesRows(canonical);
  assert.equal(rows.length, 2, "one primary source per draft, stored without tracking parameters");
  const siteId = await websiteId(SITE);
  for (const r of rows) {
    assert.equal(r.is_primary, true);
    assert.ok(feed.items.some((i) => i.title === r.source_title));
    assert.equal(r.article.status, "pending_review");
    assert.equal(r.article.website_id, siteId);
    assert.equal(r.article.generation_meta.created_by, "backend");
    assert.equal(r.article.generation_meta.model, "fake-model");
    assert.notEqual(r.article.category_id, null);
  }
  const seen = await seenRows(canonical);
  assert.deepEqual(seen.map((s) => s.outcome).sort(), ["drafted", "drafted"]);
});

test("a second run with the same feed creates nothing", async () => {
  const feed = makeFeed(2);
  const { writer, calls } = fakeWriter();
  await run([feed], writer);
  const second = await run([feed], writer);
  assert.equal(second.site.drafted, 0);
  assert.equal(second.site.duplicates, 2);
  assert.equal(calls.length, 2, "the writer is not called again");
  assert.equal(second.summary.allFailed, false, "nothing new is not a failure");
  assert.equal((await sourcesRows(feed.items.map((i) => i.link))).length, 2);
});

test("off-topic stories are remembered and not sent to the writer again", async () => {
  const feed = makeFeed(2);
  const { writer, calls } = fakeWriter(() => "off_topic");
  const first = await run([feed], writer);
  await run([feed], writer);
  assert.equal(first.site.offTopic, 2);
  assert.equal(calls.length, 2);
  const seen = await seenRows(feed.items.map((i) => i.link));
  assert.deepEqual(seen.map((s) => s.outcome).sort(), ["off_topic", "off_topic"]);
  assert.equal((await sourcesRows(feed.items.map((i) => i.link))).length, 0);
});

test("thin stories are skipped without calling the writer", async () => {
  const feed = makeFeed(1, { summary: "Short." });
  const { writer, calls } = fakeWriter();
  const { site } = await run([feed], writer, { web: fakeWeb([feed], { pages: false }) });
  assert.equal(site.tooThin, 1);
  assert.equal(calls.length, 0);
  assert.deepEqual((await seenRows([feed.items[0].link])).map((s) => s.outcome), ["too_thin"]);
});

test("thin stories don't use up the story budget", async () => {
  const thin = makeFeed(5, { summary: "Short." });
  const good = makeFeed(2);
  for (const i of good.items) i.pubDate = new Date(Date.now() - 30 * 60_000).toUTCString();
  const feed = { url: thin.url, items: [...thin.items, ...good.items] };
  const { writer, calls } = fakeWriter();
  const { site } = await run([feed], writer, {
    over: { maxDraftsPerRun: 2 },
    web: fakeWeb([feed], { missingPages: thin.items.map((i) => i.link) }),
  });
  assert.equal(site.tooThin, 5);
  assert.equal(site.drafted, 2, "the good stories behind the thin ones still get drafted");
  assert.equal(calls.length, 2);
});

test("Claude is called at most twice the draft limit per site", async () => {
  const feed = makeFeed(8);
  const { writer, calls } = fakeWriter(() => "off_topic");
  const { site } = await run([feed], writer, { over: { maxDraftsPerRun: 2 } });
  assert.equal(calls.length, 4);
  assert.equal(site.offTopic, 4);
});

test("stops at maxDraftsPerRun", async () => {
  const feed = makeFeed(5);
  const { writer, calls } = fakeWriter();
  const over = { maxDraftsPerRun: 2 };
  const first = await run([feed], writer, { over });
  assert.equal(first.site.drafted, 2);
  assert.equal(calls.length, 2);
  assert.equal((await seenRows(feed.items.map((i) => i.link))).length, 2, "stories not considered stay unseen");
  const second = await run([feed], writer, { over });
  const third = await run([feed], writer, { over });
  assert.equal(second.site.drafted, 2);
  assert.equal(third.site.drafted, 1);
});

test("dry run writes nothing", async () => {
  const feed = makeFeed(2);
  const { writer, calls } = fakeWriter();
  const { site, lines } = await run([feed], writer, { opts: { dryRun: true } });
  assert.equal(site.drafted, 2);
  assert.equal(calls.length, 2);
  assert.ok(lines.some((l) => l.includes("DRY RUN") && l.includes("category funding-deals")), lines.join("\n"));
  const urls = feed.items.map((i) => i.link);
  assert.equal((await seenRows(urls)).length, 0);
  assert.equal((await sourcesRows(urls)).length, 0);
});

test("a held lock makes the run exit without work", async () => {
  const { data: got, error } = await db.rpc("try_acquire_automation_lock", { p_name: "automation", p_ttl_seconds: 600 });
  assert.equal(error, null);
  assert.equal(got, true);
  try {
    const feed = makeFeed(1);
    const { writer, calls } = fakeWriter();
    const { summary, lines } = await run([feed], writer);
    assert.equal(summary.skippedLocked, true);
    assert.equal(summary.sites.length, 0);
    assert.equal(calls.length, 0);
    assert.ok(lines.includes("Another run is in progress; exiting."), lines.join("\n"));
  } finally {
    await db.rpc("release_automation_lock", { p_name: "automation" });
  }
  // Released after a normal run too: a new run can start.
  const { writer } = fakeWriter();
  const after = await run([makeFeed(1)], writer);
  assert.equal(after.summary.skippedLocked, false);
  const again = await run([makeFeed(1)], writer);
  assert.equal(again.summary.skippedLocked, false);
});

test("unusable Claude output on one story is remembered and the run continues", async () => {
  const feed = makeFeed(2);
  const failing = feed.items[0].link;
  const { writer, calls } = fakeWriter((input) => (input.item.url === failing ? "bad_output" : "draft"));
  const { summary, site } = await run([feed], writer);
  assert.equal(calls.length, 2);
  assert.equal(site.failed, 1);
  assert.equal(site.drafted, 1);
  assert.equal(summary.allFailed, false);
  assert.deepEqual((await seenRows([failing])).map((s) => s.outcome), ["failed"]);
});

test("a temporary Claude error leaves the story for the next run", async () => {
  const feed = makeFeed(1);
  const url = feed.items[0].link;
  const first = await run([feed], fakeWriter(() => "overloaded").writer);
  assert.equal(first.site.failed, 1);
  assert.equal(first.summary.allFailed, true, "nothing worked, so the run fails");
  assert.equal((await seenRows([url])).length, 0, "not remembered");
  const second = await run([feed], fakeWriter().writer);
  assert.equal(second.site.drafted, 1);
});

for (const [kind, label] of [
  ["unauthorized", "an invalid Claude key"],
  ["no_credentials", "a missing Claude key"],
]) {
  test(`${label} stops the run as failed and remembers nothing`, async () => {
    const feed = makeFeed(3);
    const { writer, calls } = fakeWriter(() => kind);
    const { summary, lines } = await run([feed], writer);
    assert.equal(calls.length, 1, "stops after the first rejected call");
    assert.equal(summary.allFailed, true);
    assert.ok(summary.fatal, "the reason is reported");
    assert.ok(lines.some((l) => l.includes("ANTHROPIC_API_KEY")), lines.join("\n"));
    assert.equal((await seenRows(feed.items.map((i) => i.link))).length, 0);
    const after = await run([makeFeed(1)], fakeWriter().writer);
    assert.equal(after.summary.skippedLocked, false, "the lock was released");
  });
}

test("too-thin stories and quiet sites don't hide a failure", async () => {
  const thin = makeFeed(1, { summary: "Short." });
  const failing = makeFeed(1);
  const feed = { url: thin.url, items: [...thin.items, ...failing.items] };
  const quiet = makeFeed(0);
  const sources = {
    ...sourcesFor([feed]),
    "dubai-startups-daily": { ...sourcesFor([quiet])[SITE] },
  };
  const { writer } = fakeWriter(() => "overloaded");
  const web = fakeWeb([feed, quiet], { missingPages: thin.items.map((i) => i.link) });
  const { summary, site } = await run([feed], writer, { sources, web });
  assert.equal(site.tooThin, 1);
  assert.equal(site.failed, 1);
  assert.equal(summary.allFailed, true);
});

test("every feed failing marks the run as failed", async () => {
  const feed = makeFeed(1);
  const { writer, calls } = fakeWriter();
  const { summary, site } = await run([feed], writer, { web: fakeWeb([feed], { failingFeeds: [feed.url] }) });
  assert.equal(calls.length, 0);
  assert.equal(site.feedErrors.length, 1);
  assert.equal(summary.allFailed, true);
});

test("the same story from a second outlet in one run is judged against the first draft", async () => {
  const feed = makeFeed(2);
  const first = feed.items[0].title;
  const { writer, inputs } = fakeWriter((input) =>
    (input.coveredHeadlines ?? []).includes(`Rewritten ${first}`) ? "duplicate" : "draft"
  );
  const { site, lines } = await run([feed], writer);
  assert.equal(site.drafted, 1);
  assert.equal(site.duplicates, 1, "counted as not new");
  assert.equal(inputs.length, 2);
  assert.ok(inputs[1].coveredHeadlines.includes(`Rewritten ${first}`), "the second call sees the first draft");
  assert.ok(lines.some((l) => l.includes("already covered")));
  const seen = await seenRows(feed.items.map((i) => i.link));
  assert.equal(seen.length, 2, "the duplicate is remembered, so Claude is not asked again");
});

test("headlines from earlier runs are passed to Claude, newest first and capped", async () => {
  const earlier = makeFeed(1);
  await run([earlier], fakeWriter().writer);
  const later = makeFeed(1);
  const { writer, inputs } = fakeWriter();
  await run([later], writer);
  const covered = inputs[0].coveredHeadlines;
  assert.equal(covered[0], `Rewritten ${earlier.items[0].title}`, "newest first");
  assert.ok(covered.length <= 40, String(covered.length));
});

/* ---------- automatic publishing ---------- */

/** An editor that records calls. `decide(input)` returns "pass", "fail" or "throw". */
function fakeChecker(decide = () => "pass") {
  const calls = [];
  const checker = async (input, draft) => {
    calls.push(draft.title);
    const kind = decide(input);
    if (kind === "throw") throw new Error("editor exploded");
    if (kind === "fail") return { passed: false, problems: ["The figure is not in the source."] };
    return { passed: true, problems: [] };
  };
  return { checker, calls };
}

async function runAuto(feeds, writer, checker, { opts = {}, over = {}, db: client = db } = {}) {
  const lines = [];
  const summary = await runAutomation(
    {
      db: client,
      writer,
      checker,
      fetchImpl: fakeWeb(feeds),
      log: (l) => lines.push(l),
      sources: sourcesFor(feeds, { autoPublish: true, maxPublishedPerDay: 1000, ...over }),
    },
    { dryRun: false, ...opts }
  );
  return { summary, lines, site: summary.sites.find((s) => s.slug === SITE) };
}

async function articlesFor(feed) {
  const rows = await sourcesRows(feed.items.map((i) => i.link));
  return rows.map((r) => r.article);
}

async function publishedToday() {
  const { count, error } = await db
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("website_id", await websiteId(SITE))
    .eq("generation_meta->>created_by", "backend")
    .gte("published_at", new Date(Date.now() - 24 * 3_600_000).toISOString());
  assert.equal(error, null);
  return count;
}

test("with auto-publish, drafts that pass the editor go live with an automatic approval", async () => {
  const feed = makeFeed(2);
  const { writer } = fakeWriter();
  const { checker, calls } = fakeChecker();
  const { summary, site } = await runAuto([feed], writer, checker);

  assert.equal(summary.allFailed, false);
  assert.equal(site.drafted, 2);
  assert.equal(site.published, 2);
  assert.equal(site.held, 0);
  assert.equal(calls.length, 2);
  for (const a of await articlesFor(feed)) {
    const { data: full } = await db.from("articles").select("status, published_at, expires_at, generation_meta").eq("id", a.id).single();
    assert.equal(full.status, "published");
    assert.equal(new Date(full.expires_at) - new Date(full.published_at), 5 * 24 * 3_600_000, "5-day window");
    assert.deepEqual(full.generation_meta.editor_check.problems, []);
    assert.equal(full.generation_meta.editor_check.passed, true);
    const { data: approvals } = await db.from("approvals").select("reviewer_id, decision, comments").eq("article_id", a.id);
    assert.equal(approvals.length, 1);
    assert.equal(approvals[0].reviewer_id, null);
    assert.equal(approvals[0].decision, "approved");
    assert.match(approvals[0].comments, /Automatic/);
    const { data: logs } = await db.from("publishing_logs").select("action, status").eq("article_id", a.id);
    assert.deepEqual(logs, [{ action: "publish", status: "success" }]);
  }
});

test("drafts the editor fails, or can't check, stay pending with the problems saved", async () => {
  const feed = makeFeed(3);
  const [passUrl, failUrl] = feed.items.map((i) => i.link);
  const { writer } = fakeWriter();
  const { checker } = fakeChecker((input) => (input.item.url === passUrl ? "pass" : input.item.url === failUrl ? "fail" : "throw"));
  const { site, lines } = await runAuto([feed], writer, checker);

  assert.equal(site.drafted, 3);
  assert.equal(site.published, 1);
  assert.equal(site.held, 2);
  const rows = await sourcesRows(feed.items.map((i) => i.link));
  const byUrl = Object.fromEntries(rows.map((r) => [r.source_url, r.article]));
  assert.equal(byUrl[passUrl].status, "published");
  assert.equal(byUrl[failUrl].status, "pending_review");
  assert.deepEqual(byUrl[failUrl].generation_meta.editor_check, {
    passed: false,
    problems: ["The figure is not in the source."],
    checked_at: byUrl[failUrl].generation_meta.editor_check.checked_at,
  });
  const thrown = rows.find((r) => r.source_url !== passUrl && r.source_url !== failUrl).article;
  assert.equal(thrown.status, "pending_review");
  assert.match(thrown.generation_meta.editor_check.problems[0], /editor exploded/);
  assert.ok(lines.some((l) => l.includes("held for review")));
  const seen = await seenRows(feed.items.map((i) => i.link));
  assert.deepEqual(seen.map((s) => s.outcome), ["drafted", "drafted", "drafted"]);
});

test("the daily limit caps publishing, and a site at its limit calls neither writer nor editor", async () => {
  const before = await publishedToday();
  const limit = before + 2;
  const first = makeFeed(5);
  const w1 = fakeWriter();
  const c1 = fakeChecker();
  const one = await runAuto([first], w1.writer, c1.checker, { over: { maxPublishedPerDay: limit } });
  assert.equal(one.site.published, 2);
  assert.equal(one.site.drafted, 2, "never drafts more than the room left under the limit");
  assert.equal(w1.calls.length, 2);
  assert.equal(await publishedToday(), limit);

  const second = makeFeed(3);
  const w2 = fakeWriter();
  const c2 = fakeChecker();
  const two = await runAuto([second], w2.writer, c2.checker, { over: { maxPublishedPerDay: limit } });
  assert.equal(w2.calls.length, 0);
  assert.equal(c2.calls.length, 0);
  assert.equal(two.site.drafted, 0);
  assert.equal(two.site.limitReached, true);
  assert.equal(two.summary.allFailed, false);
  assert.ok(two.lines.some((l) => /daily limit/.test(l)));
  assert.deepEqual(await seenRows(second.items.map((i) => i.link)), [], "stories are left for a later run");
});

test("auto-publish off keeps drafts pending and skips the editor", async () => {
  const feed = makeFeed(2);
  const { writer } = fakeWriter();
  const { checker, calls } = fakeChecker();
  const { site } = await runAuto([feed], writer, checker, { over: { autoPublish: false } });
  assert.equal(site.drafted, 2);
  assert.equal(site.published, 0);
  assert.equal(calls.length, 0);
  for (const a of await articlesFor(feed)) {
    assert.equal(a.status, "pending_review");
    assert.equal(a.generation_meta.editor_check, undefined);
  }
});

test("a dry run with auto-publish runs the editor but writes nothing", async () => {
  const feed = makeFeed(2);
  const { writer } = fakeWriter();
  const { checker, calls } = fakeChecker((input) => (input.item.url === feed.items[0].link ? "pass" : "fail"));
  const { site, lines } = await runAuto([feed], writer, checker, { opts: { dryRun: true } });
  assert.equal(calls.length, 2);
  assert.equal(site.drafted, 2);
  assert.equal(site.published, 0);
  assert.deepEqual(await sourcesRows(feed.items.map((i) => i.link)), []);
  assert.deepEqual(await seenRows(feed.items.map((i) => i.link)), []);
  assert.ok(lines.some((l) => /editor: would publish/.test(l)));
  assert.ok(lines.some((l) => /editor: would hold/.test(l)));
});

test("if publishing fails after the draft is saved, the draft stays pending and the run goes on", async () => {
  const feed = makeFeed(2);
  const failingApprovals = new Proxy(db, {
    get(target, prop) {
      if (prop === "from") {
        return (table) =>
          table === "approvals" ? { insert: async () => ({ error: { message: "approvals unavailable" } }) } : target.from(table);
      }
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const { writer } = fakeWriter();
  const { checker } = fakeChecker();
  const { summary, site, lines } = await runAuto([feed], writer, checker, { db: failingApprovals });
  assert.equal(summary.allFailed, false);
  assert.equal(site.drafted, 2);
  assert.equal(site.published, 0);
  assert.equal(site.held, 2);
  for (const a of await articlesFor(feed)) assert.equal(a.status, "pending_review");
  assert.ok(lines.some((l) => /could not publish/.test(l) && /approvals unavailable/.test(l)));
});

test("auto-published articles carry no links in the body, only the source credit", async () => {
  const feed = makeFeed(1);
  const base = fakeWriter();
  const writer = async (input) => {
    const result = await base.writer(input);
    result.draft.content_html = '<p>Sign up at <a href="https://spam.example/offer">this page</a> today.</p>';
    return result;
  };
  const seen = [];
  const checker = async (_input, draft) => {
    seen.push(draft.content_html);
    return { passed: true, problems: [] };
  };
  await runAuto([feed], writer, checker);
  assert.deepEqual(seen, ["<p>Sign up at this page today.</p>"], "the editor checks the body without links");
  const [article] = await articlesFor(feed);
  const { data } = await db.from("articles").select("status, content").eq("id", article.id).single();
  assert.equal(data.status, "published");
  assert.ok(!data.content.includes("spam.example"));
  assert.equal(data.content.match(/<a /g).length, 1, "only the source credit links out");
});

test("if the status update fails after the approval, the approval is withdrawn", async () => {
  const feed = makeFeed(1);
  const failingUpdate = new Proxy(db, {
    get(target, prop) {
      if (prop === "from") {
        return (table) => {
          const real = target.from(table);
          if (table !== "articles") return real;
          return new Proxy(real, {
            get(t, p) {
              if (p === "update") return () => ({ eq: async () => ({ error: { message: "articles update failed" } }) });
              const v = t[p];
              return typeof v === "function" ? v.bind(t) : v;
            },
          });
        };
      }
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const { writer } = fakeWriter();
  const { checker } = fakeChecker();
  const { site, lines } = await runAuto([feed], writer, checker, { db: failingUpdate });
  assert.equal(site.published, 0);
  assert.equal(site.held, 1);
  const [article] = await articlesFor(feed);
  assert.equal(article.status, "pending_review");
  const { data: approvals } = await db
    .from("approvals")
    .select("decision, comments")
    .eq("article_id", article.id)
    .order("reviewed_at", { ascending: false });
  assert.equal(approvals[0].decision, "changes_requested", "the latest decision blocks a one-click publish");
  assert.match(approvals[0].comments, /could not be published automatically/i);
  assert.ok(lines.some((l) => /could not publish/.test(l) && /articles update failed/.test(l)));
});
