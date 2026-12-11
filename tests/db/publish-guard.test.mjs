import test from "node:test";
import assert from "node:assert/strict";
import { approve, hoursFromNow, makeArticle, publishWithApproval, serviceClient, userClient } from "./helpers.mjs";

const db = serviceClient();
const FIVE_DAYS_MS = 5 * 24 * 3_600_000;

async function publish(id, extra = {}) {
  return db.from("articles").update({ status: "published", ...extra }).eq("id", id).select("*").single();
}

test("publishing without an approval is refused", async () => {
  const a = await makeArticle({ status: "pending_review" });
  const { error } = await publish(a.id);
  assert.match(error?.message ?? "", /no approval yet/);
});

test("inserting a new article directly as published is refused", async () => {
  await assert.rejects(makeArticle({ status: "published" }), /no approval yet/);
});

test("approved article publishes and expires exactly 5 days after published_at", async () => {
  const a = await makeArticle({ status: "pending_review" });
  await approve(a.id);
  const { data, error } = await publish(a.id);
  assert.equal(error, null);
  assert.ok(data.published_at);
  assert.equal(Date.parse(data.expires_at) - Date.parse(data.published_at), FIVE_DAYS_MS);
});

test("editing content after approval blocks publishing", async () => {
  const a = await makeArticle({ status: "pending_review" });
  await approve(a.id);
  await db.from("articles").update({ content: "<p>Changed after review</p>" }).eq("id", a.id);
  const { error } = await publish(a.id);
  assert.match(error?.message ?? "", /content changed since approval/);
});

test("approval older than 7 days blocks publishing", async () => {
  const a = await makeArticle({ status: "pending_review" });
  await approve(a.id, { reviewed_at: hoursFromNow(-8 * 24) });
  const { error } = await publish(a.id);
  assert.match(error?.message ?? "", /older than 7 days/);
});

test("a later rejection overrides an earlier approval", async () => {
  const a = await makeArticle({ status: "pending_review" });
  await approve(a.id, { reviewed_at: hoursFromNow(-2) });
  await approve(a.id, { decision: "rejected", reviewed_at: hoursFromNow(-1) });
  const { error } = await publish(a.id);
  assert.match(error?.message ?? "", /latest decision is rejected/);
});

test("editing a live article's content is refused; non-content edits still work", async () => {
  const a = await publishWithApproval();
  const content = await db.from("articles").update({ content: "<p>Sneaky edit</p>" }).eq("id", a.id);
  assert.match(content.error?.message ?? "", /content changed since approval/);

  const flag = await db.from("articles").update({ include_in_sitemap: false }).eq("id", a.id).select("include_in_sitemap").single();
  assert.equal(flag.error, null);
  assert.equal(flag.data.include_in_sitemap, false);
});

test("republishing never extends expiry", async () => {
  const first = await publishWithApproval({}, { published_at: hoursFromNow(-48) });
  assert.equal(Date.parse(first.expires_at) - Date.parse(first.published_at), FIVE_DAYS_MS);
  await db.from("articles").update({ status: "archived" }).eq("id", first.id);
  await approve(first.id);
  const { data, error } = await publish(first.id);
  assert.equal(error, null);
  assert.equal(data.expires_at, first.expires_at);
});

test("CMS flow works: a super admin approves in their own session, then publishes", async () => {
  const { client, userId } = await userClient("super_admin");
  const a = await makeArticle({ status: "pending_review" });

  const approval = await client
    .from("approvals")
    .insert({ article_id: a.id, reviewer_id: userId, decision: "approved", comments: null, reviewed_at: new Date().toISOString() })
    .select("*")
    .single();
  assert.equal(approval.error, null);

  const approved = await client.from("articles").update({ status: "approved" }).eq("id", a.id).select("status").single();
  assert.equal(approved.error, null);

  const published = await client.from("articles").update({ status: "published" }).eq("id", a.id).select("status, expires_at").single();
  assert.equal(published.error, null);
  assert.equal(published.data.status, "published");
  assert.ok(published.data.expires_at);
});
