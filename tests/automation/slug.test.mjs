import test from "node:test";
import assert from "node:assert/strict";
import { slugify, uniqueSlug } from "../../automation/lib/slug.ts";

test("slugify makes a lowercase hyphenated ASCII slug", () => {
  assert.equal(slugify("  Riyadh's SaaS firm Foo raises $12M — Series A!  "), "riyadh-s-saas-firm-foo-raises-12m-series-a");
  assert.equal(slugify("Café Zürich opens"), "cafe-zurich-opens");
});

test("long titles are cut to 80 characters at a word boundary", () => {
  const s = slugify("word ".repeat(40));
  assert.ok(s.length <= 80);
  assert.ok(!s.endsWith("-"));
  assert.equal(
    slugify("Veeam regional director discusses security guardrails for AI adoption in the Middle East"),
    "veeam-regional-director-discusses-security-guardrails-for-ai-adoption-in-the"
  );
  assert.equal(slugify("x".repeat(100)), "x".repeat(80), "one very long word is cut hard");
});

test("Arabic headline gets a story-<hash> slug", () => {
  const s = uniqueSlug("الذكاء الاصطناعي في السعودية", new Set(), "https://x.test/y");
  assert.match(s, /^story-[0-9a-f]{8}$/);
  assert.equal(uniqueSlug("الذكاء الاصطناعي في السعودية", new Set(), "https://x.test/y"), s, "same seed, same slug");
  assert.notEqual(uniqueSlug("الذكاء الاصطناعي في السعودية", new Set(), "https://x.test/z"), s);
});

test("colliding slugs get numbered", () => {
  assert.equal(uniqueSlug("AI News", new Set(["ai-news", "ai-news-2"]), "seed"), "ai-news-3");
  assert.equal(uniqueSlug("AI News", new Set(), "seed"), "ai-news");
});
