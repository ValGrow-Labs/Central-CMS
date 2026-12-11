import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { localEnv } from "./env.mjs";

const { url, serviceKey } = localEnv();
const db = createClient(url, serviceKey, { auth: { persistSession: false } });

// Same embed string as PUBLIC_ARTICLE_SELECT in src/lib/api-helpers.ts. The public API
// depends on the FK name articles_category_id_fkey and the article_tags -> website_tags link.
const PUBLIC_ARTICLE_SELECT = `
  id, website_id, category_id, title, slug, excerpt, content, featured_image, image_alt, author,
  seo_title, meta_description, canonical_url, og_title, og_description, og_image, twitter_title,
  twitter_description, structured_data, allow_indexing, include_in_sitemap, published_at, updated_at,
  website_categories!articles_category_id_fkey ( id, name, slug ),
  article_tags ( website_tags ( id, name, slug, is_active ) )
`;

test("seed creates the five active websites", async () => {
  const { data, error } = await db.from("websites").select("slug").eq("is_active", true);
  assert.equal(error, null);
  assert.deepEqual(
    data.map((r) => r.slug).sort(),
    ["ai-watch-mena", "dubai-startups-daily", "gulf-saas-review", "mena-cyberwire", "saudi-future-tech"]
  );
});

test("public article select embeds category and tags", async () => {
  const { data: site } = await db.from("websites").select("id").eq("slug", "gulf-saas-review").single();
  const { data: cat, error: catErr } = await db
    .from("website_categories")
    .select("id, slug")
    .eq("website_id", site.id)
    .limit(1)
    .single();
  assert.equal(catErr, null);
  const tagSlug = `t-${randomUUID().slice(0, 8)}`;
  const { data: tag, error: tagErr } = await db
    .from("website_tags")
    .insert({ website_id: site.id, name: tagSlug, slug: tagSlug })
    .select("id")
    .single();
  assert.equal(tagErr, null);
  const { data: art, error: artErr } = await db
    .from("articles")
    .insert({ website_id: site.id, category_id: cat.id, title: "Embed check", slug: `embed-${randomUUID().slice(0, 8)}` })
    .select("id")
    .single();
  assert.equal(artErr, null);
  const { error: linkErr } = await db.from("article_tags").insert({ article_id: art.id, tag_id: tag.id, website_id: site.id });
  assert.equal(linkErr, null);

  const { data, error } = await db.from("articles").select(PUBLIC_ARTICLE_SELECT).eq("id", art.id).single();
  assert.equal(error, null);
  assert.equal(data.website_categories.slug, cat.slug);
  assert.equal(data.article_tags[0].website_tags.slug, tagSlug);
  assert.equal(data.content, "");

  await db.from("articles").delete().eq("id", art.id);
  await db.from("website_tags").delete().eq("id", tag.id);
});

test("create-admin makes an active super admin, and re-running it is safe", async () => {
  const { execFileSync } = await import("node:child_process");
  const email = `admin-${randomUUID().slice(0, 8)}@local.test`;
  const env = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceKey };
  for (let i = 0; i < 2; i++) {
    const out = execFileSync(process.execPath, ["scripts/create-admin.ts", email, "Passw0rd!x", "Test Admin"], {
      env,
      encoding: "utf8",
    });
    assert.match(out, new RegExp(`Admin ready: ${email}`));
  }
  const { data: users } = await db.auth.admin.listUsers({ perPage: 1000 });
  const user = users.users.find((u) => u.email === email);
  const { data: profile } = await db.from("user_profiles").select("role, is_active, full_name").eq("id", user.id).single();
  assert.deepEqual(profile, { role: "super_admin", is_active: true, full_name: "Test Admin" });
  await db.auth.admin.deleteUser(user.id);
});

test("new auth user gets an inactive editor profile", async () => {
  const email = `user-${randomUUID().slice(0, 8)}@local.test`;
  const { data: created, error } = await db.auth.admin.createUser({ email, password: "Passw0rd!x", email_confirm: true });
  assert.equal(error, null);
  const { data: profile, error: pErr } = await db
    .from("user_profiles")
    .select("role, is_active")
    .eq("id", created.user.id)
    .single();
  assert.equal(pErr, null);
  assert.deepEqual(profile, { role: "editor", is_active: false });
  await db.auth.admin.deleteUser(created.user.id);
});
