import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fetchAllFeeds, parseFeed } from "../../automation/lib/feeds.ts";
import { SITE_SOURCES } from "../../automation/config/sources.ts";

const rss = readFileSync(new URL("./fixtures/rss.xml", import.meta.url), "utf8");
const atom = readFileSync(new URL("./fixtures/atom.xml", import.meta.url), "utf8");
const feed = { name: "Test Feed", url: "https://example.com/feed" };

test("parses RSS items with title, link, summary, date and publisher", () => {
  const items = parseFeed(rss, feed);
  assert.deepEqual(items[0], {
    title: "Riyadh SaaS firm Foo raises $12M",
    url: "https://example.com/foo-raises?utm_source=rss",
    summary: "Foo, a Riyadh-based SaaS company, raised $12M & plans to hire.",
    publishedAt: "2026-12-10T08:00:00.000Z",
    publisher: "Arab News",
    feedName: "Test Feed",
  });
});

test("parses Atom entries using the alternate link", () => {
  const items = parseFeed(atom, { name: "Atom Test", url: "https://example.org/feed" });
  assert.deepEqual(items, [
    {
      title: "Dubai startup Bar launches app",
      url: "https://example.org/bar-launch",
      summary: "Bar launched its first app in Dubai.",
      publishedAt: "2026-12-09T12:30:00.000Z",
      publisher: "Atom Test",
      feedName: "Atom Test",
    },
  ]);
});

test("drops items without a link; keeps items without a date as publishedAt null", () => {
  const items = parseFeed(rss, feed);
  assert.deepEqual(
    items.map((i) => [i.title, i.publishedAt, i.publisher]),
    [
      ["Riyadh SaaS firm Foo raises $12M", "2026-12-10T08:00:00.000Z", "Arab News"],
      ["Undated item", null, "Test Feed"],
    ]
  );
});

test("one failing feed is reported and the rest still return items", async () => {
  const fetchImpl = async (url) => {
    if (url.includes("forbidden")) return new Response("nope", { status: 403 });
    if (url.includes("html")) return new Response("<!DOCTYPE html><html><body>Error</body></html>", { status: 200 });
    return new Response(rss, { status: 200, headers: { "content-type": "application/rss+xml" } });
  };
  const { items, errors } = await fetchAllFeeds(
    [
      { name: "Forbidden", url: "https://a.test/forbidden" },
      { name: "HTML page", url: "https://a.test/html" },
      { name: "Good", url: "https://a.test/good" },
    ],
    { fetchImpl }
  );
  assert.equal(items.length, 2);
  assert.deepEqual(errors.map((e) => e.feed).sort(), ["Forbidden", "HTML page"]);
  assert.match(errors.find((e) => e.feed === "Forbidden").error, /403/);
});

test("a feed that never answers times out instead of hanging the run", async () => {
  const fetchImpl = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(new Error("aborted")));
    });
  const started = Date.now();
  const { items, errors } = await fetchAllFeeds([{ name: "Slow", url: "https://a.test/slow" }], { fetchImpl, timeoutMs: 50 });
  assert.equal(items.length, 0);
  assert.equal(errors.length, 1);
  assert.ok(Date.now() - started < 2000);
});

test("every site has a topic, at least 3 feeds and the spec's default limits", () => {
  assert.deepEqual(Object.keys(SITE_SOURCES).sort(), [
    "ai-watch-mena",
    "dubai-startups-daily",
    "gulf-saas-review",
    "mena-cyberwire",
    "saudi-future-tech",
  ]);
  for (const [slug, cfg] of Object.entries(SITE_SOURCES)) {
    assert.ok(cfg.topic.length > 20, `${slug} topic`);
    assert.ok(cfg.feeds.length >= 3, `${slug} needs at least 3 feeds`);
    assert.equal(cfg.maxDraftsPerRun, 3);
    assert.equal(cfg.lookbackHours, 48);
    for (const f of cfg.feeds) assert.match(f.url, /^https:\/\//, `${slug} feed ${f.name}`);
  }
});
