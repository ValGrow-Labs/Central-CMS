import test from "node:test";
import assert from "node:assert/strict";
import { createCmsClient, htmlToBlocks, blocksToText } from "../site-client/cms-client.ts";

const BASE = "https://cms.test/";
const SITE = "mena-cyberwire";

/** One article as the CMS public API returns it (fields the client ignores are left out). */
function apiArticle(over = {}) {
  return {
    id: "264379bf-ce61-4899-8a95-6f8458e9b37c",
    title: "GitHub says customer data was exposed",
    slug: "github-says-customer-data-was-exposed",
    excerpt: "GitHub has notified enterprise customers.",
    content:
      '<p>GitHub has begun notifying customers, <strong>SecurityWeek</strong> reported.</p><h2>What was taken</h2><ul><li>names</li><li>contacts</li></ul><p>Source: <a href="https://www.securityweek.com/github" rel="nofollow noopener" target="_blank">SecurityWeek</a></p>',
    featured_image: null,
    image_alt: null,
    author: "MENA Cyber Wire Staff",
    seo_title: "GitHub confirms customer data stolen",
    meta_description: "GitHub notified enterprise customers.",
    published_at: "2026-12-11T13:48:18.468098+00:00",
    updated_at: "2026-12-11T13:47:43.182334+00:00",
    category: { id: "c1", name: "Threats & Incidents", slug: "threats-incidents" },
    tags: [{ id: "t1", name: "Breach", slug: "breach" }],
    ...over,
  };
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fetch that records URLs and answers from `respond(url)`. */
function fakeFetch(respond) {
  const urls = [];
  const fn = async (url, init) => {
    urls.push(String(url));
    return respond(String(url), init);
  };
  return { fn, urls };
}

function client(fetchImpl, over = {}) {
  const logs = [];
  let clock = 1_000_000;
  const c = createCmsClient({
    baseUrl: BASE,
    site: SITE,
    fetchImpl,
    now: () => clock,
    log: (m) => logs.push(m),
    ...over,
  });
  return { c, logs, advance: (ms) => (clock += ms) };
}

test("html becomes paragraphs, headings, lists and quotes with inline formatting", () => {
  const blocks = htmlToBlocks(
    '<p>Hello <strong>bold</strong> and <em>soft</em> <a href="https://x.test/a?b=1&amp;c=2">link</a>.</p>' +
      "<h2>Section</h2><h4>Minor</h4><ol><li>one</li><li>two <b>2</b></li></ol>" +
      "<blockquote><p>Quoted words</p></blockquote>"
  );
  assert.deepEqual(blocks, [
    {
      type: "p",
      inlines: [
        { text: "Hello " },
        { text: "bold", bold: true },
        { text: " and " },
        { text: "soft", italic: true },
        { text: " " },
        { text: "link", href: "https://x.test/a?b=1&c=2" },
        { text: "." },
      ],
    },
    { type: "h2", inlines: [{ text: "Section" }] },
    { type: "h3", inlines: [{ text: "Minor" }] },
    { type: "ol", items: [[{ text: "one" }], [{ text: "two " }, { text: "2", bold: true }]] },
    { type: "quote", inlines: [{ text: "Quoted words" }] },
  ]);
});

test("scripts, styles and unsafe links are dropped; text is decoded and whitespace collapsed", () => {
  const blocks = htmlToBlocks(
    '<script>alert(1)</script><style>p{}</style><p onclick="x()">Tom &amp; Jerry&nbsp;&#8217;s\n   <a href="javascript:alert(1)">bad</a> <a href=" HTTPS://ok.test ">ok</a></p><iframe src="https://evil.test">frame text</iframe>'
  );
  assert.deepEqual(blocks, [
    {
      type: "p",
      inlines: [{ text: "Tom & Jerry ’s bad " }, { text: "ok", href: "HTTPS://ok.test" }],
    },
  ]);
});

test("stray text becomes a paragraph and broken html does not throw", () => {
  assert.deepEqual(htmlToBlocks("Just text"), [{ type: "p", inlines: [{ text: "Just text" }] }]);
  assert.deepEqual(htmlToBlocks("<p>open <strong>never closed"), [
    { type: "p", inlines: [{ text: "open " }, { text: "never closed", bold: true }] },
  ]);
  assert.deepEqual(htmlToBlocks("a < b and <p></p>"), [{ type: "p", inlines: [{ text: "a < b and" }] }]);
  assert.deepEqual(htmlToBlocks(""), []);
});

test("blocks flatten to plain text, one string per block", () => {
  assert.deepEqual(blocksToText(htmlToBlocks("<p>A <em>b</em></p><ul><li>x</li><li>y</li></ul><h2>H</h2>")), [
    "A b",
    "• x\n• y",
    "H",
  ]);
});

test("a client without a CMS address does nothing", async () => {
  const { fn, urls } = fakeFetch(() => json({ articles: [apiArticle()] }));
  for (const baseUrl of [undefined, "", "   "]) {
    const c = createCmsClient({ baseUrl, site: SITE, fetchImpl: fn });
    assert.equal(c.enabled, false);
    assert.deepEqual(await c.listArticles(), []);
    assert.equal(await c.getArticle("github-says-customer-data-was-exposed"), null);
  }
  assert.equal(urls.length, 0);
});

test("lists articles in the site's terms", async () => {
  const { fn, urls } = fakeFetch(() => json({ articles: [apiArticle()], pagination: { total: 1 } }));
  const { c } = client(fn);
  const [a, ...rest] = await c.listArticles(30);
  assert.equal(rest.length, 0);
  assert.equal(urls[0], "https://cms.test/api/public/articles?website=mena-cyberwire&limit=30");
  assert.equal(a.id, "264379bf-ce61-4899-8a95-6f8458e9b37c");
  assert.equal(a.slug, "github-says-customer-data-was-exposed");
  assert.equal(a.title, "GitHub says customer data was exposed");
  assert.equal(a.excerpt, "GitHub has notified enterprise customers.");
  assert.equal(a.author, "MENA Cyber Wire Staff");
  assert.equal(a.publishedAt, "2026-12-11T13:48:18.468Z");
  assert.equal(a.updatedAt, "2026-12-11T13:47:43.182Z");
  assert.deepEqual(a.category, { slug: "threats-incidents", name: "Threats & Incidents" });
  assert.deepEqual(a.tags, ["Breach"]);
  assert.equal(a.imageUrl, null);
  assert.equal(a.seoTitle, "GitHub confirms customer data stolen");
  assert.equal(a.metaDescription, "GitHub notified enterprise customers.");
  assert.equal(a.readMinutes, 1);
  assert.deepEqual(a.source, { name: "SecurityWeek", url: "https://www.securityweek.com/github" });
  assert.equal(a.blocks[1].type, "h2");
  assert.equal(a.blocks.at(-1).inlines.at(-1).href, "https://www.securityweek.com/github");
});

test("articles the client can't use safely are skipped", async () => {
  const good = apiArticle();
  const { fn } = fakeFetch(() =>
    json({
      articles: [
        apiArticle({ slug: "../admin" }),
        apiArticle({ slug: undefined }),
        apiArticle({ title: "" }),
        apiArticle({ published_at: "not a date" }),
        "not an object",
        apiArticle({ featured_image: "javascript:alert(1)", image_alt: "x" }),
        good,
      ],
    })
  );
  const { c } = client(fn);
  const list = await c.listArticles();
  assert.deepEqual(
    list.map((a) => a.slug),
    [good.slug, good.slug]
  );
  assert.equal(list[0].imageUrl, null, "only web image links are kept");
  assert.equal(list[0].seoTitle, "GitHub confirms customer data stolen");
});

test("seo fields fall back to the title and excerpt; a missing excerpt comes from the text", async () => {
  const { fn } = fakeFetch(() =>
    json({ articles: [apiArticle({ seo_title: null, meta_description: "", excerpt: null, featured_image: "https://img.test/a.jpg" })] })
  );
  const { c } = client(fn);
  const [a] = await c.listArticles();
  assert.equal(a.seoTitle, a.title);
  assert.equal(a.excerpt, "GitHub has begun notifying customers, SecurityWeek reported.");
  assert.equal(a.metaDescription, a.excerpt);
  assert.equal(a.imageUrl, "https://img.test/a.jpg");
});

test("results are cached for a minute", async () => {
  const { fn, urls } = fakeFetch(() => json({ articles: [apiArticle()] }));
  const { c, advance } = client(fn);
  await c.listArticles();
  await c.listArticles();
  assert.equal(urls.length, 1);
  advance(61_000);
  await c.listArticles();
  assert.equal(urls.length, 2);
});

test("when the CMS fails, the last good list is served for up to an hour, then nothing", async () => {
  let mode = "ok";
  const { fn } = fakeFetch(() => {
    if (mode === "ok") return json({ articles: [apiArticle()] });
    if (mode === "500") return json({ error: "boom" }, 500);
    if (mode === "html") return new Response("<html>oops</html>", { status: 200 });
    throw new Error("connect ECONNREFUSED");
  });
  const { c, logs, advance } = client(fn);
  assert.equal((await c.listArticles()).length, 1);
  for (const m of ["500", "html", "down"]) {
    mode = m;
    advance(61_000);
    assert.equal((await c.listArticles()).length, 1, `stale list served when ${m}`);
  }
  assert.ok(logs.length >= 3, "each failure is logged");
  advance(3_600_000);
  assert.deepEqual(await c.listArticles(), []);
});

test("a slow CMS is cut off by the timeout", async () => {
  const slow = (url, init) =>
    new Promise((resolve, reject) => {
      init.signal.addEventListener("abort", () => reject(init.signal.reason));
    });
  const { c, logs } = client(slow, { timeoutMs: 20 });
  assert.deepEqual(await c.listArticles(), []);
  assert.equal(logs.length, 1);
});

test("one article by slug; missing and unsafe slugs return null", async () => {
  const { fn, urls } = fakeFetch((url) =>
    url.includes("/missing") ? json({ error: "Published article not found." }, 404) : json({ article: apiArticle() })
  );
  const { c, logs } = client(fn, { baseUrl: "https://cms.test///" });
  const a = await c.getArticle("github-says-customer-data-was-exposed");
  assert.equal(a.title, "GitHub says customer data was exposed");
  assert.equal(urls[0], "https://cms.test/api/public/articles/github-says-customer-data-was-exposed?website=mena-cyberwire");
  assert.equal(await c.getArticle("missing"), null);
  assert.equal(logs.length, 0, "a 404 is normal, not logged");
  assert.equal(await c.getArticle("../../etc"), null);
  assert.equal(await c.getArticle("Has Spaces"), null);
  assert.equal(urls.length, 2, "unsafe slugs never reach the network");
});

test("after a failure the CMS is left alone for 30 seconds, so a hung CMS doesn't slow every page", async () => {
  let down = true;
  const { fn, urls } = fakeFetch(() => {
    if (down) throw new Error("connect ETIMEDOUT");
    return json({ articles: [apiArticle()] });
  });
  const { c, advance } = client(fn);
  assert.deepEqual(await c.listArticles(), []);
  advance(10_000);
  assert.deepEqual(await c.listArticles(), [], "answered at once from memory");
  assert.equal(urls.length, 1, "no second request within 30 s");
  down = false;
  advance(21_000);
  assert.equal((await c.listArticles()).length, 1, "tries again after 30 s");
  assert.equal(urls.length, 2);
});

test("callers asking at the same moment share one request", async () => {
  let release;
  const gate = new Promise((r) => (release = r));
  const { fn, urls } = fakeFetch(async () => {
    await gate;
    return json({ articles: [apiArticle()] });
  });
  const { c } = client(fn);
  const both = Promise.all([c.listArticles(), c.listArticles()]);
  release();
  const [a, b] = await both;
  assert.equal(urls.length, 1);
  assert.equal(a.length, 1);
  assert.equal(b.length, 1);
});
