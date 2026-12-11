import { XMLParser } from "fast-xml-parser";
import type { FeedItem, FeedSource } from "./types.ts";

export const USER_AGENT = "Mozilla/5.0 (compatible; CentralCMSNewsBot/1.0)";
const DEFAULT_TIMEOUT_MS = 15_000;

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  textNodeName: "#text",
  isArray: (name) => name === "item" || name === "entry" || name === "link",
});

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", "#39": "'", nbsp: " " };

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+|#39);/gi, (match, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : match;
    }
    return ENTITIES[code.toLowerCase()] ?? match;
  });
}

export function stripHtml(html: string): string {
  return decodeEntities(html.replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function textOf(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return textOf(value[0]);
  if (typeof value === "object" && "#text" in value) return textOf((value as Record<string, unknown>)["#text"]);
  return "";
}

function toIso(value: unknown): string | null {
  const raw = textOf(value).trim();
  if (!raw) return null;
  const ms = Date.parse(raw);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

function rssLink(item: Record<string, unknown>): string {
  const links = (item.link as unknown[] | undefined) ?? [];
  for (const l of links) {
    const t = textOf(l).trim();
    if (t) return t;
  }
  const guid = item.guid as Record<string, unknown> | string | undefined;
  if (guid && typeof guid === "object" && guid["@_isPermaLink"] !== "false") return textOf(guid).trim();
  return "";
}

function atomLink(entry: Record<string, unknown>): string {
  const links = ((entry.link as unknown[] | undefined) ?? []) as Record<string, string>[];
  const alt = links.find((l) => !l["@_rel"] || l["@_rel"] === "alternate");
  return (alt?.["@_href"] ?? "").trim();
}

/** Parses RSS 2.0, RSS 1.0 (RDF) or Atom. Throws if the document is neither. */
export function parseFeed(xml: string, feed: FeedSource): FeedItem[] {
  const doc = parser.parse(xml) as Record<string, any>;
  const rssItems: Record<string, unknown>[] | undefined = doc?.rss?.channel?.item ?? doc?.["rdf:RDF"]?.item;
  const atomEntries: Record<string, unknown>[] | undefined = doc?.feed?.entry;

  if (!rssItems && !atomEntries && !doc?.rss && !doc?.feed && !doc?.["rdf:RDF"]) {
    throw new Error("Not an RSS or Atom feed");
  }

  const items: FeedItem[] = [];
  for (const it of rssItems ?? []) {
    const url = rssLink(it);
    const title = stripHtml(textOf(it.title));
    if (!url || !title) continue;
    items.push({
      title,
      url,
      summary: stripHtml(textOf(it.description) || textOf(it["content:encoded"])),
      publishedAt: toIso(it.pubDate ?? it["dc:date"]),
      publisher: stripHtml(textOf(it.source)) || feed.name,
      feedName: feed.name,
    });
  }
  for (const en of atomEntries ?? []) {
    const url = atomLink(en);
    const title = stripHtml(textOf(en.title));
    if (!url || !title) continue;
    items.push({
      title,
      url,
      summary: stripHtml(textOf(en.summary) || textOf(en.content)),
      publishedAt: toIso(en.published ?? en.updated),
      publisher: feed.name,
      feedName: feed.name,
    });
  }
  return items;
}

export interface FetchOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

export async function fetchFeed(feed: FeedSource, opts: FetchOptions = {}): Promise<FeedItem[]> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error(`Timed out after ${timeoutMs} ms`));
    }, timeoutMs);
  });
  try {
    const res = await Promise.race([
      fetchImpl(feed.url, {
        signal: controller.signal,
        headers: {
          "user-agent": USER_AGENT,
          accept: "application/rss+xml, application/atom+xml, application/xml;q=0.9, text/xml;q=0.9, */*;q=0.5",
        },
      }),
      timeout,
    ]);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = await Promise.race([res.text(), timeout]);
    return parseFeed(body, feed);
  } finally {
    clearTimeout(timer);
  }
}

/** Fetches every feed; a failing feed is reported in `errors` and never stops the others. */
export async function fetchAllFeeds(
  feeds: FeedSource[],
  opts: FetchOptions = {}
): Promise<{ items: FeedItem[]; errors: { feed: string; error: string }[] }> {
  const results = await Promise.allSettled(feeds.map((f) => fetchFeed(f, opts)));
  const items: FeedItem[] = [];
  const errors: { feed: string; error: string }[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") items.push(...r.value);
    else errors.push({ feed: feeds[i].name, error: r.reason instanceof Error ? r.reason.message : String(r.reason) });
  });
  return { items, errors };
}
