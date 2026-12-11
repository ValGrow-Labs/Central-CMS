// Run: node --test tests/review.test.mjs   (Node 22.18+/24 strips the TypeScript types of src/lib/review.ts)
import test from "node:test";
import assert from "node:assert/strict";
import {
  approvalState,
  expiryState,
  likelyDuplicates,
  provenance,
  sortApprovals,
} from "../src/lib/review.ts";

const NOW = new Date("2026-12-10T12:00:00Z");
const H = 3_600_000;
const iso = (offsetHours) => new Date(NOW.getTime() + offsetHours * H).toISOString();

test("unpublished articles are never public", () => {
  for (const status of ["draft", "pending_review", "approved", "scheduled", "rejected", "archived"]) {
    assert.equal(expiryState({ status, published_at: iso(-1), expires_at: iso(100) }, NOW).kind, "not_public");
  }
  assert.equal(expiryState({ status: "published", published_at: null }, NOW).kind, "not_public");
});

test("published article is live inside its seven-day window", () => {
  const s = expiryState({ status: "published", published_at: iso(-24), expires_at: iso(144) }, NOW);
  assert.equal(s.kind, "live");
  assert.equal(s.hoursLeft, 144);
  assert.equal(s.computed, false);
});

test("expired exactly at published_at + 7 days", () => {
  assert.equal(expiryState({ status: "published", published_at: iso(-168), expires_at: iso(0) }, NOW).kind, "expired");
  assert.equal(expiryState({ status: "published", published_at: iso(-167), expires_at: iso(1) }, NOW).kind, "live");
});

test("a stored expiry beyond seven days is capped (republishing cannot extend visibility)", () => {
  const s = expiryState({ status: "published", published_at: iso(-170), expires_at: iso(500) }, NOW);
  assert.equal(s.kind, "expired");
  assert.equal(s.expiresAt, iso(-2));
});

test("missing expiry is computed from the original publication time", () => {
  const s = expiryState({ status: "published", published_at: iso(-10), expires_at: null }, NOW);
  assert.equal(s.kind, "live");
  assert.equal(s.computed, true);
  assert.equal(s.expiresAt, iso(158));
});

test("future publication time is not yet visible", () => {
  assert.equal(expiryState({ status: "published", published_at: iso(5), expires_at: iso(173) }, NOW).kind, "not_yet_visible");
});

const article = { id: "a1", website_id: "w1", updated_at: iso(-5) };

test("latest decision wins", () => {
  const approvals = [
    { article_id: "a1", decision: "approved", reviewed_at: iso(-4) },
    { article_id: "a1", decision: "rejected", reviewed_at: iso(-3) },
    { article_id: "other", decision: "approved", reviewed_at: iso(-1) },
  ];
  assert.equal(approvalState(article, approvals, NOW).kind, "rejected");
  assert.equal(sortApprovals(approvals)[0].article_id, "other");
});

test("valid approval", () => {
  const s = approvalState(article, [{ article_id: "a1", decision: "approved", reviewed_at: iso(-4) }], NOW);
  assert.deepEqual(s, { kind: "approved", at: iso(-4) });
});

test("editing after approval makes the approval stale", () => {
  const edited = { ...article, updated_at: iso(-1) };
  const s = approvalState(edited, [{ article_id: "a1", decision: "approved", reviewed_at: iso(-4) }], NOW);
  assert.equal(s.kind, "approval_stale");
  assert.equal(s.reason, "edited_after_approval");
});

test("approval older than seven days is stale", () => {
  const old = { ...article, updated_at: iso(-200) };
  const s = approvalState(old, [{ article_id: "a1", decision: "approved", reviewed_at: iso(-169) }], NOW);
  assert.equal(s.reason, "older_than_7_days");
});

test("approval recorded for another website is stale", () => {
  const s = approvalState(article, [{ article_id: "a1", decision: "approved", reviewed_at: iso(-4), website_id: "w2" }], NOW);
  assert.equal(s.reason, "other_website");
});

test("no decision", () => {
  assert.equal(approvalState(article, [], NOW).kind, "none");
});

test("provenance recognises backend drafts only", () => {
  assert.deepEqual(provenance({ created_by: "backend", model: "ollama:qwen2.5:3b" }), { source: "backend", model: "ollama:qwen2.5:3b" });
  assert.deepEqual(provenance({ created_by: "someone" }), { source: "manual", model: null });
  assert.deepEqual(provenance(null), { source: "manual", model: null });
});

test("likely duplicates stay within one website", () => {
  const all = [
    { id: "1", website_id: "w1", slug: "a", title: "Same Title" },
    { id: "2", website_id: "w1", slug: "b", title: "same title " },
    { id: "3", website_id: "w2", slug: "a", title: "Same Title" },
    { id: "4", website_id: "w1", slug: "a", title: "Different" },
  ];
  assert.deepEqual(likelyDuplicates(all[0], all).map((a) => a.id), ["2", "4"]);
});
