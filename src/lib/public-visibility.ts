/**
 * Five-day public visibility window.
 *
 * An article is public only while `status = 'published'`, `published_at <= now` and
 * `expires_at > now`. The database sets `expires_at = published_at + 5 days` on publish
 * (supabase/migrations/20261211000003_publish_rules.sql) and enforces the same rule in row-level
 * security; the public API filters on it too, as a second layer.
 */
export function publicVisibilityNow(): string {
  return new Date().toISOString();
}
