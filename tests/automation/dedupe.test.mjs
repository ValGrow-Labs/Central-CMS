import test from "node:test";
import assert from "node:assert/strict";
import { canonicalUrl, filterBroadItems, isNearDuplicate, selectCandidates } from "../../automation/lib/dedupe.ts";

const NOW = new Date("2026-12-11T12:00:00Z");
const item = (over) => ({
  title: "Story",
  url: "https://news.test/story",
  summary: "Summary",
  publishedAt: "2026-12-11T10:00:00.000Z",
  publisher: "News Test",
  feedName: "Feed A",
  ...over,
});
const opts = (over = {}) => ({ seenUrls: new Set(), recentTitles: [], now: NOW, lookbackHours: 48, limit: 10, ...over });

test("canonical URL drops tracking parameters and the fragment, and lowercases the host", () => {
  assert.equal(
    canonicalUrl("https://News.Test/a/b?id=7&utm_source=rss&utm_medium=x&fbclid=1&gclid=2#top"),
    "https://news.test/a/b?id=7"
  );
  assert.equal(canonicalUrl("not a url"), "not a url");
});

test("drops items older than the lookback window", () => {
  const out = selectCandidates(
    [
      item({ title: "Fresh story about funding", url: "https://news.test/fresh", publishedAt: "2026-12-10T12:00:00.000Z" }),
      item({ title: "Old story about funding", url: "https://news.test/old", publishedAt: "2026-12-09T11:59:00.000Z" }),
    ],
    opts()
  );
  assert.deepEqual(out.map((i) => i.url), ["https://news.test/fresh"]);
});

test("same story in two feeds becomes one candidate with a clean URL", () => {
  const out = selectCandidates(
    [
      item({ url: "https://news.test/story?utm_source=feed-a", feedName: "Feed A" }),
      item({ url: "https://news.test/story?utm_campaign=b", feedName: "Feed B" }),
    ],
    opts()
  );
  assert.equal(out.length, 1);
  assert.equal(out[0].url, "https://news.test/story");
});

test("skips URLs already seen for this site", () => {
  const out = selectCandidates(
    [item({ url: "https://news.test/seen?utm_source=x" }), item({ title: "Brand new thing", url: "https://news.test/new" })],
    opts({ seenUrls: new Set(["https://news.test/seen"]) })
  );
  assert.deepEqual(out.map((i) => i.url), ["https://news.test/new"]);
});

test("skips near-duplicate titles of recent articles and of each other", () => {
  assert.equal(isNearDuplicate("Saudi startup raises $10M in Series A", "Saudi Startup Raises $10M in Series A round"), true);
  assert.equal(isNearDuplicate("Saudi startup raises $10M in Series A", "Dubai bank launches cloud platform"), false);

  const out = selectCandidates(
    [
      item({ title: "Saudi Startup Raises $10M in Series A round", url: "https://news.test/1" }),
      item({ title: "Dubai bank launches cloud platform", url: "https://news.test/2" }),
      item({ title: "Dubai Bank launches cloud platform!", url: "https://other.test/2b" }),
    ],
    opts({ recentTitles: ["Saudi startup raises $10M in Series A"] })
  );
  assert.deepEqual(out.map((i) => i.url), ["https://news.test/2"]);
});

test("respects the limit and orders newest first, undated last", () => {
  const out = selectCandidates(
    [
      item({ title: "Alpha company news today", url: "https://news.test/a", publishedAt: "2026-12-11T08:00:00.000Z" }),
      item({ title: "Bravo undated piece here", url: "https://news.test/b", publishedAt: null }),
      item({ title: "Charlie newest item now", url: "https://news.test/c", publishedAt: "2026-12-11T11:00:00.000Z" }),
      item({ title: "Delta middle story here", url: "https://news.test/d", publishedAt: "2026-12-11T09:00:00.000Z" }),
    ],
    opts({ limit: 3 })
  );
  assert.deepEqual(out.map((i) => i.url), ["https://news.test/c", "https://news.test/d", "https://news.test/a"]);

  const withUndated = selectCandidates(
    [item({ title: "Bravo undated piece here", url: "https://news.test/b", publishedAt: null }), item({ title: "Alpha company news today", url: "https://news.test/a" })],
    opts()
  );
  assert.deepEqual(withUndated.map((i) => i.url), ["https://news.test/a", "https://news.test/b"]);
});

test("items from broad feeds need a whole-word keyword; focused feeds pass as they are", () => {
  const items = [
    item({ title: "Dubai mall reopens after renovation", url: "https://n.test/1", feedName: "Broad" }),
    item({ title: "UAE launches new AI lab in Abu Dhabi", url: "https://n.test/2", feedName: "Broad" }),
    item({ title: "Retail figures", summary: "Spending on artificial intelligence rose", url: "https://n.test/3", feedName: "Broad" }),
    item({ title: "Anything from the focused feed", url: "https://n.test/4", feedName: "Focused" }),
  ];
  const out = filterBroadItems(items, new Set(["Broad"]), ["AI", "artificial intelligence"]);
  assert.deepEqual(out.map((i) => i.url), ["https://n.test/2", "https://n.test/3", "https://n.test/4"]);
});
