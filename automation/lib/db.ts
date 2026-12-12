import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SeenOutcome, SiteConfig, SiteContext } from "./types.ts";

/**
 * Supabase client with the service role key. Server-side only: it bypasses row-level security,
 * so it must never be used from browser code or exposed through NEXT_PUBLIC_* variables.
 */
export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

const PAGE = 1000;
const LOCK_NAME = "automation";

type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/** Reads every row, a page at a time (the API returns at most 1000 rows per request). */
async function selectAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await page(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

function check(error: { message: string } | null, what: string): void {
  if (error) throw new Error(`${what}: ${error.message}`);
}

/** Active websites among the configured ones, with their categories and default author. */
export async function loadSiteContexts(db: SupabaseClient, sources: Record<string, SiteConfig>): Promise<SiteContext[]> {
  const slugs = Object.keys(sources);
  if (slugs.length === 0) return [];
  const { data: sites, error } = await db
    .from("websites")
    .select("id, slug, name, website_settings(settings), website_categories(id, slug, name, is_active, display_order)")
    .in("slug", slugs)
    .eq("is_active", true);
  check(error, "load websites");
  return (sites ?? []).map((site) => {
    const settingsRow = Array.isArray(site.website_settings) ? site.website_settings[0] : site.website_settings;
    const author = (settingsRow?.settings as Record<string, unknown> | undefined)?.default_author;
    const categories = ((site.website_categories ?? []) as Array<{ id: string; slug: string; name: string; is_active: boolean; display_order: number }>)
      .filter((c) => c.is_active)
      .sort((a, b) => a.display_order - b.display_order)
      .map(({ id, slug, name }) => ({ id, slug, name }));
    return {
      websiteId: site.id as string,
      slug: site.slug as string,
      name: site.name as string,
      topic: sources[site.slug as string].topic,
      defaultAuthor: typeof author === "string" && author.trim() ? author.trim() : `${site.name} Staff`,
      categories,
    };
  });
}

/** Source URLs this site has already looked at or written about. */
export async function loadSeenUrls(db: SupabaseClient, websiteId: string): Promise<Set<string>> {
  const [seen, sources] = await Promise.all([
    selectAll<{ source_url: string }>((from, to) =>
      db.from("automation_seen_items").select("source_url").eq("website_id", websiteId).order("id").range(from, to)
    ),
    selectAll<{ source_url: string }>((from, to) =>
      db
        .from("article_sources")
        .select("source_url, articles!inner(website_id)")
        .eq("articles.website_id", websiteId)
        .order("id")
        .range(from, to)
    ),
  ]);
  return new Set([...seen, ...sources].map((r) => r.source_url));
}

export interface RecentArticle {
  title: string;
  sourceTitles: string[];
}

/** This site's articles since `since`, newest first, with the source headlines they were written from. */
export async function loadRecentArticles(db: SupabaseClient, websiteId: string, since: Date): Promise<RecentArticle[]> {
  const rows = await selectAll<{ title: string; article_sources: Array<{ source_title: string | null }> }>((from, to) =>
    db
      .from("articles")
      .select("title, article_sources(source_title)")
      .eq("website_id", websiteId)
      .gte("created_at", since.toISOString())
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to)
  );
  return rows.map((row) => ({
    title: row.title,
    sourceTitles: (row.article_sources ?? []).flatMap((s) => (s.source_title ? [s.source_title] : [])),
  }));
}

export async function loadTakenSlugs(db: SupabaseClient, websiteId: string): Promise<Set<string>> {
  const rows = await selectAll<{ slug: string }>((from, to) =>
    db.from("articles").select("slug").eq("website_id", websiteId).order("id").range(from, to)
  );
  return new Set(rows.map((r) => r.slug));
}

/** Inserts the draft and its primary source. If the source can't be saved, the draft is removed again. */
export async function insertDraft(
  db: SupabaseClient,
  row: Record<string, unknown>,
  source: { url: string; title: string; publisher: string }
): Promise<string> {
  const { data, error } = await db.from("articles").insert(row).select("id").single();
  check(error, "insert article");
  const articleId = (data as { id: string }).id;
  const { error: sourceError } = await db.from("article_sources").insert({
    article_id: articleId,
    source_url: source.url,
    source_title: source.title,
    publisher: source.publisher,
    is_primary: true,
  });
  if (sourceError) {
    await db.from("articles").delete().eq("id", articleId);
    throw new Error(`insert article source: ${sourceError.message}`);
  }
  return articleId;
}

/** Automation articles of one website published at or after `since` (any current status). */
export async function countAutoPublishedSince(db: SupabaseClient, websiteId: string, since: Date): Promise<number> {
  const { count, error } = await db
    .from("articles")
    .select("id", { count: "exact", head: true })
    .eq("website_id", websiteId)
    .eq("generation_meta->>created_by", "backend")
    .gte("published_at", since.toISOString());
  check(error, "count published articles");
  return count ?? 0;
}

export const AUTO_APPROVAL_NOTE = "Automatic: passed the editor check.";

/**
 * Publishes a saved draft without a human: records an approval with no reviewer, then sets the
 * status. The database still enforces its rules (current approval, 5-day window).
 */
export async function publishAutomatically(db: SupabaseClient, articleId: string, websiteId: string): Promise<void> {
  const { error: approvalError } = await db.from("approvals").insert({
    article_id: articleId,
    reviewer_id: null,
    decision: "approved",
    comments: AUTO_APPROVAL_NOTE,
  });
  check(approvalError, "approve article");
  const { error } = await db.from("articles").update({ status: "published" }).eq("id", articleId);
  if (error) {
    // Withdraw the approval: the latest decision wins, so nobody can publish this draft in one
    // click believing it was reviewed, and the Review page shows it as needing a look.
    await db.from("approvals").insert({
      article_id: articleId,
      reviewer_id: null,
      decision: "changes_requested",
      comments: `It could not be published automatically (${error.message}). Review it before publishing.`,
    });
    throw new Error(`publish article: ${error.message}`);
  }
  const now = new Date().toISOString();
  // The log is a record only; the article is already live if this insert fails.
  await db.from("publishing_logs").insert({
    article_id: articleId,
    website_id: websiteId,
    action: "publish",
    status: "success",
    idempotency_key: `${articleId}:publish:automatic`,
    response_details: { from_status: "pending_review", to_status: "published", comment: AUTO_APPROVAL_NOTE },
    attempted_at: now,
    completed_at: now,
  });
}

export async function recordSeen(db: SupabaseClient, websiteId: string, url: string, outcome: SeenOutcome): Promise<void> {
  const { error } = await db
    .from("automation_seen_items")
    .upsert(
      { website_id: websiteId, source_url: url, outcome, seen_at: new Date().toISOString() },
      { onConflict: "website_id,source_url" }
    );
  check(error, "record seen item");
}

export async function acquireLock(db: SupabaseClient, ttlSeconds = 1800): Promise<boolean> {
  const { data, error } = await db.rpc("try_acquire_automation_lock", { p_name: LOCK_NAME, p_ttl_seconds: ttlSeconds });
  check(error, "acquire lock");
  return data === true;
}

export async function releaseLock(db: SupabaseClient): Promise<void> {
  const { error } = await db.rpc("release_automation_lock", { p_name: LOCK_NAME });
  check(error, "release lock");
}
