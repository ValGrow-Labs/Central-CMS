import type { FeedItem } from "./types.ts";

const TRACKING_PARAM = /^(utm_.+|fbclid|gclid|mc_cid|mc_eid)$/i;

/** Same story, same URL: drops tracking parameters and the fragment, lowercases the host. */
export function canonicalUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  parsed.hash = "";
  for (const key of [...parsed.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) parsed.searchParams.delete(key);
  }
  return parsed.toString();
}

/** Lowercase, punctuation to spaces, single spaces. Keeps Arabic and other scripts. */
export function normalizeTitle(title: string): string {
  return title
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function significantWords(title: string): Set<string> {
  return new Set(normalizeTitle(title).split(" ").filter((w) => w.length >= 3));
}

/** Equal after normalizing, or at least 80% of significant words (3+ letters) shared. */
export function isNearDuplicate(a: string, b: string): boolean {
  const na = normalizeTitle(a);
  const nb = normalizeTitle(b);
  if (na !== "" && na === nb) return true;
  const wa = significantWords(a);
  const wb = significantWords(b);
  if (wa.size === 0 || wb.size === 0) return false;
  let shared = 0;
  for (const w of wa) if (wb.has(w)) shared++;
  return shared / (wa.size + wb.size - shared) >= 0.8;
}

function publishedMs(item: FeedItem): number | null {
  if (!item.publishedAt) return null;
  const ms = Date.parse(item.publishedAt);
  return Number.isNaN(ms) ? null : ms;
}

export interface SelectOptions {
  /** Canonical URLs this site has already looked at. */
  seenUrls: Set<string>;
  /** Titles of this site's recent articles. */
  recentTitles: string[];
  now: Date;
  lookbackHours: number;
  limit: number;
}

/**
 * Newest first (undated last), skipping items older than the lookback window,
 * URLs already seen, and stories that repeat one already picked or recently written.
 * Returned items carry their canonical URL.
 */
export function selectCandidates(items: FeedItem[], opts: SelectOptions): FeedItem[] {
  const cutoff = opts.now.getTime() - opts.lookbackHours * 3_600_000;
  const dated = items
    .map((item) => ({ item: { ...item, url: canonicalUrl(item.url) }, ms: publishedMs(item) }))
    .filter(({ ms }) => ms === null || ms >= cutoff)
    .sort((a, b) => (b.ms ?? -Infinity) - (a.ms ?? -Infinity));

  const picked: FeedItem[] = [];
  const pickedUrls = new Set<string>();
  for (const { item } of dated) {
    if (picked.length >= opts.limit) break;
    if (opts.seenUrls.has(item.url) || pickedUrls.has(item.url)) continue;
    if (opts.recentTitles.some((t) => isNearDuplicate(t, item.title))) continue;
    if (picked.some((p) => isNearDuplicate(p.title, item.title))) continue;
    picked.push(item);
    pickedUrls.add(item.url);
  }
  return picked;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Items from broad feeds stay only if the title or summary contains one of the
 * site's keywords as a whole word (any case). Items from focused feeds all stay.
 */
export function filterBroadItems(items: FeedItem[], broadFeedNames: Set<string>, keywords: string[]): FeedItem[] {
  const patterns = keywords.map((k) => new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(k)}(?![\\p{L}\\p{N}])`, "iu"));
  return items.filter((item) => {
    if (!broadFeedNames.has(item.feedName)) return true;
    const text = `${item.title} ${item.summary}`;
    return patterns.some((p) => p.test(text));
  });
}
