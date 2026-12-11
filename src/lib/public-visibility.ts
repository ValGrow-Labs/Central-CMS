/**
 * Seven-day public visibility window.
 *
 * An article is public only while `status = 'published'`, `published_at <= now` and
 * `expires_at > now`. The same rule is enforced in the database by migration
 * P2-003 (AI-News-Automation/db/migrations/p2/003_expiry_enforcement.sql); this copy keeps
 * the CMS public API correct before that migration is applied, and is a second layer after.
 */
export function publicVisibilityNow(): string {
  return new Date().toISOString();
}
