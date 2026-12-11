// Shared helpers for tests that run against the local Supabase stack.
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { localEnv } from "./env.mjs";

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

let service = null;
export function serviceClient() {
  if (!service) {
    const { url, serviceKey } = localEnv();
    service = createClient(url, serviceKey, opts);
  }
  return service;
}

export function anonClient() {
  const { url, anonKey } = localEnv();
  return createClient(url, anonKey, opts);
}

const siteIds = new Map();
export async function websiteId(slug) {
  if (!siteIds.has(slug)) {
    const { data, error } = await serviceClient().from("websites").select("id").eq("slug", slug).single();
    if (error) throw new Error(`website ${slug}: ${error.message}`);
    siteIds.set(slug, data.id);
  }
  return siteIds.get(slug);
}

/**
 * Creates a login and returns a client signed in as it.
 * role: 'super_admin' (active), 'editor' (active, no site unless membership given), 'inactive'.
 */
export async function userClient(role, membership) {
  const db = serviceClient();
  const email = `${role}-${randomUUID().slice(0, 8)}@local.test`;
  const password = "Passw0rd!x";
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw new Error(error.message);
  const userId = data.user.id;
  if (role !== "inactive") {
    const { error: pErr } = await db
      .from("user_profiles")
      .update({ role, is_active: true })
      .eq("id", userId);
    if (pErr) throw new Error(pErr.message);
  }
  if (membership) {
    const { error: mErr } = await db.from("website_memberships").insert({
      user_id: userId,
      website_id: await websiteId(membership.websiteSlug),
      role: membership.role,
    });
    if (mErr) throw new Error(mErr.message);
  }
  const client = anonClient();
  const { error: sErr } = await client.auth.signInWithPassword({ email, password });
  if (sErr) throw new Error(sErr.message);
  return { client, userId };
}

/** Inserts an article with the service client (bypasses RLS) and returns the row. */
export async function makeArticle(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const row = {
    website_id: overrides.website_id ?? (await websiteId("gulf-saas-review")),
    title: `Test article ${suffix}`,
    slug: `test-${suffix}`,
    content: "<p>Body</p>",
    ...overrides,
  };
  const { data, error } = await serviceClient().from("articles").insert(row).select("*").single();
  if (error) throw new Error(`makeArticle: ${error.message}`);
  return data;
}

export const hoursFromNow = (h) => new Date(Date.now() + h * 3_600_000).toISOString();

/** Records a review decision with the service client (reviewer_id null). */
export async function approve(articleId, { decision = "approved", reviewed_at = new Date().toISOString() } = {}) {
  const { data, error } = await serviceClient()
    .from("approvals")
    .insert({ article_id: articleId, decision, reviewed_at })
    .select("*")
    .single();
  if (error) throw new Error(`approve: ${error.message}`);
  return data;
}

/** Creates an article, approves it and publishes it. Extra publish fields (e.g. published_at) go in `publish`. */
export async function publishWithApproval(overrides = {}, publish = {}) {
  const article = await makeArticle(overrides);
  await approve(article.id);
  const { data, error } = await serviceClient()
    .from("articles")
    .update({ status: "published", ...publish })
    .eq("id", article.id)
    .select("*")
    .single();
  if (error) throw new Error(`publishWithApproval: ${error.message}`);
  return data;
}
