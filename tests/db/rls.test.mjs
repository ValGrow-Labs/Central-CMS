import test from "node:test";
import assert from "node:assert/strict";
import { anonClient, hoursFromNow, makeArticle, serviceClient, userClient, websiteId } from "./helpers.mjs";

// Puts an article live without going through review. Replaced by publishWithApproval once the
// publish guard exists (Task 3).
async function liveArticle(overrides = {}) {
  return makeArticle({ status: "published", published_at: hoursFromNow(-1), expires_at: hoursFromNow(24), ...overrides });
}

test("anonymous visitors see only live published articles", async () => {
  const draft = await makeArticle();
  const live = await liveArticle();
  const expired = await liveArticle({ published_at: hoursFromNow(-240), expires_at: hoursFromNow(-120) });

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

test.todo("nobody but the service role can read automation tables");
