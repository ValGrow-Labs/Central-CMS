/**
 * Pure helpers for the Editorial Review page (src/app/review/page.tsx).
 *
 * They only describe state; they never decide whether an article may be published. The
 * database is the authority (supabase/migrations/20261211000003_publish_rules.sql): publishing
 * needs a latest approval that matches the article's current content hash and website and is at
 * most 7 days old, and an article is public for 5 days from its first publication.
 */

export const VISIBILITY_DAYS = 5;
export const APPROVAL_MAX_AGE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type ExpiryState =
  | { kind: "not_public" }
  | { kind: "not_yet_visible"; publishedAt: string }
  | { kind: "live"; expiresAt: string; hoursLeft: number; computed: boolean }
  | { kind: "expired"; expiresAt: string; computed: boolean };

export interface ExpiryInput {
  status: string;
  published_at: string | null;
  expires_at?: string | null;
}

/** Seven-day window from the ORIGINAL publication time; republishing never extends it. */
export function expiryState(article: ExpiryInput, now: Date = new Date()): ExpiryState {
  if (article.status !== "published" || !article.published_at) return { kind: "not_public" };
  const published = Date.parse(article.published_at);
  if (Number.isNaN(published)) return { kind: "not_public" };
  if (published > now.getTime()) return { kind: "not_yet_visible", publishedAt: article.published_at };
  const stored = article.expires_at ? Date.parse(article.expires_at) : NaN;
  const computed = Number.isNaN(stored);
  // Never trust a stored expiry later than the 7-day maximum.
  const max = published + VISIBILITY_DAYS * DAY_MS;
  const expires = computed ? max : Math.min(stored, max);
  const expiresAt = new Date(expires).toISOString();
  if (now.getTime() >= expires) return { kind: "expired", expiresAt, computed };
  return { kind: "live", expiresAt, hoursLeft: Math.floor((expires - now.getTime()) / 3_600_000), computed };
}

export interface ApprovalLike {
  article_id: string;
  decision: string;
  reviewed_at: string;
  comments?: string | null;
  reviewer_id?: string;
  content_hash?: string | null;
  website_id?: string | null;
}

export type ApprovalState =
  | { kind: "none" }
  | { kind: "rejected"; at: string }
  | { kind: "changes_requested"; at: string }
  | { kind: "approved"; at: string }
  | { kind: "approval_stale"; at: string; reason: "edited_after_approval" | "older_than_7_days" | "other_website" };

/** Newest decision first, stable for equal timestamps. */
export function sortApprovals<T extends ApprovalLike>(approvals: T[]): T[] {
  return [...approvals].sort((a, b) => Date.parse(b.reviewed_at) - Date.parse(a.reviewed_at));
}

/**
 * The latest decision wins. An approval is shown as stale when the article changed after it,
 * when it is older than 7 days, or when it was recorded for another website. This is a display
 * hint only (updated_at also moves for non-content edits); the database compares content hashes.
 */
export function approvalState(
  article: { id: string; website_id: string; updated_at: string },
  approvals: ApprovalLike[],
  now: Date = new Date()
): ApprovalState {
  const latest = sortApprovals(approvals.filter((a) => a.article_id === article.id))[0];
  if (!latest) return { kind: "none" };
  if (latest.decision === "rejected") return { kind: "rejected", at: latest.reviewed_at };
  if (latest.decision === "changes_requested") return { kind: "changes_requested", at: latest.reviewed_at };
  if (latest.decision !== "approved") return { kind: "none" };
  const reviewed = Date.parse(latest.reviewed_at);
  if (latest.website_id && latest.website_id !== article.website_id) {
    return { kind: "approval_stale", at: latest.reviewed_at, reason: "other_website" };
  }
  if (now.getTime() - reviewed > APPROVAL_MAX_AGE_DAYS * DAY_MS) {
    return { kind: "approval_stale", at: latest.reviewed_at, reason: "older_than_7_days" };
  }
  if (Date.parse(article.updated_at) - reviewed > 1000) {
    return { kind: "approval_stale", at: latest.reviewed_at, reason: "edited_after_approval" };
  }
  return { kind: "approved", at: latest.reviewed_at };
}

export interface GenerationMeta {
  created_by?: string;
  model?: string | null;
  prompt_version?: string | null;
  ai_generated?: boolean;
}

/** Provenance written by the backend (app/services/article_persistence.py). */
export function provenance(meta: unknown): { source: "backend" | "manual"; model: string | null } {
  if (meta && typeof meta === "object" && (meta as GenerationMeta).created_by === "backend") {
    const model = (meta as GenerationMeta).model;
    return { source: "backend", model: typeof model === "string" ? model : null };
  }
  return { source: "manual", model: null };
}

/** Articles on the same website that share a slug or an identical title (case-insensitive). */
export function likelyDuplicates<T extends { id: string; website_id: string; slug: string; title: string }>(
  target: T,
  all: T[]
): T[] {
  const title = target.title.trim().toLowerCase();
  return all.filter(
    (a) =>
      a.id !== target.id &&
      a.website_id === target.website_id &&
      (a.slug === target.slug || (title.length > 0 && a.title.trim().toLowerCase() === title))
  );
}
