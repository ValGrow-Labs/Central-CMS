import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { hoursFromNow, makeArticle, publishWithApproval, serviceClient, websiteId } from "./helpers.mjs";
import { localEnv } from "./env.mjs";

const db = serviceClient();
const AI = { created_by: "backend", model: "claude-opus-5-5", prompt_version: "test", ai_generated: true };

async function exists(table, id) {
  const { data } = await db.from(table).select("id").eq("id", id);
  return data.length === 1;
}

async function runCleanup() {
  const { data, error } = await db.rpc("cleanup_expired_content");
  assert.equal(error, null);
  return data;
}

test("deletes expired published articles and their sources, approvals and tags", async () => {
  const site = await websiteId("gulf-saas-review");
  // Published 6 days ago: expired 1 day ago.
  const a = await publishWithApproval({}, { published_at: hoursFromNow(-6 * 24) });
  const { data: src } = await db
    .from("article_sources")
    .insert({ article_id: a.id, source_url: `https://example.com/${a.slug}`, is_primary: true })
    .select("id")
    .single();
  const slug = `tag-${randomUUID().slice(0, 8)}`;
  const { data: tag } = await db.from("website_tags").insert({ website_id: site, name: slug, slug }).select("id").single();
  await db.from("article_tags").insert({ article_id: a.id, tag_id: tag.id, website_id: site });

  const counts = await runCleanup();
  assert.ok(counts.expired_published >= 1);
  assert.equal(await exists("articles", a.id), false);
  assert.equal(await exists("article_sources", src.id), false);
  const { data: approvals } = await db.from("approvals").select("id").eq("article_id", a.id);
  assert.equal(approvals.length, 0);
  const { data: links } = await db.from("article_tags").select("tag_id").eq("article_id", a.id);
  assert.equal(links.length, 0);
});

test("keeps published articles that are still inside their 5 days", async () => {
  const a = await publishWithApproval({}, { published_at: hoursFromNow(-4 * 24) });
  await runCleanup();
  assert.equal(await exists("articles", a.id), true);
});

test("deletes unpublished AI drafts older than 5 days but keeps fresh ones", async () => {
  const old = await makeArticle({ status: "pending_review", generation_meta: AI, created_at: hoursFromNow(-6 * 24) });
  const oldRejected = await makeArticle({ status: "rejected", generation_meta: AI, created_at: hoursFromNow(-6 * 24) });
  const fresh = await makeArticle({ status: "pending_review", generation_meta: AI, created_at: hoursFromNow(-24) });
  const counts = await runCleanup();
  assert.ok(counts.stale_ai_drafts >= 2);
  assert.equal(await exists("articles", old.id), false);
  assert.equal(await exists("articles", oldRejected.id), false);
  assert.equal(await exists("articles", fresh.id), true);
});

test("never deletes drafts written by people", async () => {
  const human = await makeArticle({ status: "draft", created_at: hoursFromNow(-30 * 24) });
  const humanPending = await makeArticle({
    status: "pending_review",
    generation_meta: { created_by: "editor" },
    created_at: hoursFromNow(-30 * 24),
  });
  await runCleanup();
  assert.equal(await exists("articles", human.id), true);
  assert.equal(await exists("articles", humanPending.id), true);
});

test("keeps scheduled AI articles", async () => {
  const scheduled = await makeArticle({
    status: "scheduled",
    scheduled_at: hoursFromNow(24),
    generation_meta: AI,
    created_at: hoursFromNow(-10 * 24),
  });
  await runCleanup();
  assert.equal(await exists("articles", scheduled.id), true);
});

test("forgets seen items after 14 days", async () => {
  const site = await websiteId("gulf-saas-review");
  const oldUrl = `https://example.com/old-${randomUUID()}`;
  const newUrl = `https://example.com/new-${randomUUID()}`;
  const { error } = await db.from("automation_seen_items").insert([
    { website_id: site, source_url: oldUrl, outcome: "off_topic", seen_at: hoursFromNow(-15 * 24) },
    { website_id: site, source_url: newUrl, outcome: "drafted", seen_at: hoursFromNow(-24) },
  ]);
  assert.equal(error, null);
  const counts = await runCleanup();
  assert.ok(counts.old_seen_items >= 1);
  const { data } = await db.from("automation_seen_items").select("source_url").in("source_url", [oldUrl, newUrl]);
  assert.deepEqual(data.map((r) => r.source_url), [newUrl]);
});

test("lock: a second acquire fails until the lock is released or expires", async () => {
  const name = `test-${randomUUID().slice(0, 8)}`;
  const first = await db.rpc("try_acquire_automation_lock", { p_name: name, p_ttl_seconds: 60 });
  assert.equal(first.data, true);
  const second = await db.rpc("try_acquire_automation_lock", { p_name: name, p_ttl_seconds: 60 });
  assert.equal(second.data, false);

  await db.rpc("release_automation_lock", { p_name: name });
  const afterRelease = await db.rpc("try_acquire_automation_lock", { p_name: name, p_ttl_seconds: 60 });
  assert.equal(afterRelease.data, true);

  // A crashed run leaves the lock behind; it stops blocking once locked_until passes.
  await db.from("automation_locks").update({ locked_until: hoursFromNow(-1) }).eq("name", name);
  const afterExpiry = await db.rpc("try_acquire_automation_lock", { p_name: name, p_ttl_seconds: 60 });
  assert.equal(afterExpiry.data, true);
  await db.rpc("release_automation_lock", { p_name: name });
});

test("npm run cleanup prints the counts", () => {
  const { url, serviceKey } = localEnv();
  const out = execFileSync(process.execPath, ["automation/cleanup.ts"], {
    env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey },
    encoding: "utf8",
  });
  const json = JSON.parse(out.trim().replace(/^Cleanup: /, ""));
  assert.deepEqual(Object.keys(json).sort(), ["expired_published", "old_seen_items", "stale_ai_drafts"]);
});
