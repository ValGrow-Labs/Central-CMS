// Fixes from the final review: client-chosen review times, the public window moving later,
// cross-site tags and logs, and media deletes that left the file in the bucket.
import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { hoursFromNow, makeArticle, publishWithApproval, serviceClient, userClient, websiteId } from "./helpers.mjs";

const db = serviceClient();
const GULF = "gulf-saas-review";
const DUBAI = "dubai-startups-daily";

test("a reviewer can't date an approval in the future", async () => {
  const { client, userId } = await userClient("editor", { websiteSlug: GULF, role: "reviewer" });
  const article = await makeArticle({ website_id: await websiteId(GULF), status: "pending_review" });
  const { data, error } = await client
    .from("approvals")
    .insert({ article_id: article.id, reviewer_id: userId, decision: "approved", reviewed_at: "2036-01-01T00:00:00Z" })
    .select("reviewed_at")
    .single();
  assert.equal(error, null);
  const drift = Math.abs(new Date(data.reviewed_at).getTime() - Date.now());
  assert.ok(drift < 60_000, `stored review time ${data.reviewed_at} should be the server's now`);

  // A later rejection is therefore the latest decision, and publishing is refused.
  await client.from("approvals").insert({ article_id: article.id, reviewer_id: userId, decision: "rejected" });
  const { error: pubErr } = await db.from("articles").update({ status: "published" }).eq("id", article.id);
  assert.match(pubErr?.message ?? "", /latest decision is rejected/);
});

test("a live article's public window can't be moved later", async () => {
  const live = await publishWithApproval({}, { published_at: hoursFromNow(-96) });
  const { client } = await userClient("editor", { websiteSlug: GULF, role: "editor" });
  const { error } = await client
    .from("articles")
    .update({ published_at: new Date().toISOString(), expires_at: null })
    .eq("id", live.id);
  assert.equal(error, null);
  const { data } = await db.from("articles").select("published_at, expires_at").eq("id", live.id).single();
  assert.equal(new Date(data.published_at).getTime(), new Date(live.published_at).getTime());
  assert.equal(new Date(data.expires_at).getTime(), new Date(live.expires_at).getTime());
});

test("a site member can't tag another site's article", async () => {
  const gulfId = await websiteId(GULF);
  const { client } = await userClient("editor", { websiteSlug: GULF, role: "editor" });
  const { data: tag, error: tagErr } = await db
    .from("website_tags")
    .insert({ website_id: gulfId, name: "Tag", slug: `tag-${randomUUID().slice(0, 8)}` })
    .select("id")
    .single();
  assert.equal(tagErr, null);
  const own = await makeArticle({ website_id: gulfId });
  const other = await makeArticle({ website_id: await websiteId(DUBAI) });

  const { error: ownErr } = await client.from("article_tags").insert({ article_id: own.id, tag_id: tag.id, website_id: gulfId });
  assert.equal(ownErr, null, "tagging an article on your own site works");
  const { error: crossErr } = await client
    .from("article_tags")
    .insert({ article_id: other.id, tag_id: tag.id, website_id: gulfId });
  assert.ok(crossErr, "tagging another site's article is refused");

  const { error: logErr } = await client
    .from("publishing_logs")
    .insert({ article_id: other.id, website_id: gulfId, action: "publish", status: "success" });
  assert.ok(logErr, "logging against another site's article is refused");
});

test("deleting an image in the CMS removes the file", async () => {
  const gulfId = await websiteId(GULF);
  const { client } = await userClient("super_admin");
  const path = `${gulfId}/delete-test-${randomUUID().slice(0, 8)}.txt`;
  const { error: upErr } = await client.storage.from("article-images").upload(path, new Blob(["x"]), { contentType: "text/plain" });
  assert.equal(upErr, null);
  const { error: rmErr } = await client.storage.from("article-images").remove([path]);
  assert.equal(rmErr, null);
  const { data: left } = await db.storage.from("article-images").list(gulfId, { search: path.split("/")[1] });
  assert.equal(left.length, 0, "the file is gone from the bucket");
});
