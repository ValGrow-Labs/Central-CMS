import test from "node:test";
import assert from "node:assert/strict";
import {
  anonClient,
  hoursFromNow,
  makeArticle,
  publishWithApproval,
  serviceClient,
  userClient,
  websiteId,
} from "./helpers.mjs";

test("anonymous visitors see only live published articles", async () => {
  const draft = await makeArticle();
  const live = await publishWithApproval({}, { published_at: hoursFromNow(-1) });
  // Published 10 days ago: its 5-day window closed 5 days ago.
  const expired = await publishWithApproval({}, { published_at: hoursFromNow(-240) });

  const { data, error } = await anonClient().from("articles").select("id").in("id", [draft.id, live.id, expired.id]);
  assert.equal(error, null);
  assert.deepEqual(data.map((r) => r.id), [live.id]);
});

test("anonymous visitors cannot write articles", async () => {
  const { error } = await anonClient()
    .from("articles")
    .insert({ website_id: await websiteId("gulf-saas-review"), title: "x", slug: `anon-${Date.now()}` });
  assert.notEqual(error, null);
});

test("active super admin reads drafts; inactive user reads none", async () => {
  const draft = await makeArticle();
  const { client: admin } = await userClient("super_admin");
  const { data: seen } = await admin.from("articles").select("id").eq("id", draft.id);
  assert.equal(seen.length, 1);

  const { client: inactive } = await userClient("inactive");
  const { data: hidden } = await inactive.from("articles").select("id").eq("id", draft.id);
  assert.equal(hidden.length, 0);
});

test("editor member can create articles only on their own site", async () => {
  const { client: editor } = await userClient("editor", { websiteSlug: "gulf-saas-review", role: "editor" });
  const own = await editor
    .from("articles")
    .insert({ website_id: await websiteId("gulf-saas-review"), title: "Mine", slug: `mine-${Date.now()}` })
    .select("id")
    .single();
  assert.equal(own.error, null);

  const other = await editor
    .from("articles")
    .insert({ website_id: await websiteId("dubai-startups-daily"), title: "Not mine", slug: `not-mine-${Date.now()}` })
    .select("id")
    .single();
  assert.notEqual(other.error, null);
});

test("super admin can upload to the article-images bucket; anonymous visitors cannot", async () => {
  const site = await websiteId("gulf-saas-review");
  const path = `${site}/${Date.now()}-rls-check.txt`;
  const { client: admin } = await userClient("super_admin");
  const up = await admin.storage.from("article-images").upload(path, new Blob(["hello"]), { contentType: "text/plain" });
  assert.equal(up.error, null);

  const anonUp = await anonClient()
    .storage.from("article-images")
    .upload(`${site}/${Date.now()}-anon.txt`, new Blob(["x"]), { contentType: "text/plain" });
  assert.notEqual(anonUp.error, null);

  await serviceClient().storage.from("article-images").remove([path]);
});

test("nobody but the service role can read automation tables or call their functions", async () => {
  const db = serviceClient();
  const site = await websiteId("gulf-saas-review");
  const url = `https://example.com/private-${Date.now()}`;
  const ins = await db.from("automation_seen_items").insert({ website_id: site, source_url: url, outcome: "drafted" });
  assert.equal(ins.error, null);

  const { client: admin } = await userClient("super_admin");
  for (const client of [anonClient(), admin]) {
    const seen = await client.from("automation_seen_items").select("id").eq("source_url", url);
    assert.ok(seen.error || seen.data.length === 0, "seen items must not be readable");
    const lock = await client.rpc("try_acquire_automation_lock", { p_name: "automation", p_ttl_seconds: 60 });
    assert.notEqual(lock.error, null, "lock function must not be callable");
    const cleanup = await client.rpc("cleanup_expired_content");
    assert.notEqual(cleanup.error, null, "cleanup function must not be callable");
  }
});
