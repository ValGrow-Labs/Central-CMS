import { createHash } from "node:crypto";

const MAX_SLUG = 80;

/**
 * Lowercase ASCII letters, digits and hyphens, at most 80 characters, cut at a word boundary
 * when possible. May be "" (e.g. Arabic titles).
 */
export function slugify(title: string): string {
  const full = title
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (full.length <= MAX_SLUG) return full;
  const cut = full.slice(0, MAX_SLUG);
  const lastHyphen = cut.lastIndexOf("-");
  const whole = full[MAX_SLUG] === "-" || lastHyphen <= 0 ? cut : cut.slice(0, lastHyphen);
  return whole.replace(/-+$/g, "");
}

/** A slug not in `taken`: the title's slug, or story-<hash of seed> when the title has no ASCII; then -2, -3, ... */
export function uniqueSlug(title: string, taken: Set<string>, seed: string): string {
  const base = slugify(title) || `story-${createHash("sha1").update(seed).digest("hex").slice(0, 8)}`;
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}
