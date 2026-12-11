/**
 * Central CMS client for the five news websites.
 *
 * Copy this file into a site unchanged (a site written in plain JavaScript can strip the types with
 * node:module's stripTypeScriptTypes). It has no dependencies and no framework imports, so it runs in
 * Next.js server code, an Express server and `node --test`. Use it from server code only.
 *
 * Article bodies arrive as HTML. htmlToBlocks turns them into plain data (paragraphs, headings,
 * lists, quotes; bold, italic and web links) for the site to render with its own components, so no
 * HTML from the CMS is ever put into a page as HTML.
 */

export type CmsInline = { text: string; bold?: boolean; italic?: boolean; href?: string };
export type CmsTextBlock = { type: "p" | "h2" | "h3" | "quote"; inlines: CmsInline[] };
export type CmsListBlock = { type: "ul" | "ol"; items: CmsInline[][] };
export type CmsBlock = CmsTextBlock | CmsListBlock;

export interface CmsArticle {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  blocks: CmsBlock[];
  author: string;
  /** ISO 8601, UTC. */
  publishedAt: string;
  updatedAt: string | null;
  category: { slug: string; name: string } | null;
  tags: string[];
  /** A web (http/https) image link, or null. */
  imageUrl: string | null;
  imageAlt: string | null;
  seoTitle: string;
  metaDescription: string;
  readMinutes: number;
  /** The original publisher, from the article's "Source:" credit line, when it has one. */
  source: { name: string; url: string } | null;
}

export type CmsFetch = (url: string, init: Record<string, unknown>) => Promise<Response>;

export interface CmsClientOptions {
  /** The CMS address (CENTRAL_CMS_URL). Empty or missing turns the client off. */
  baseUrl: string | undefined;
  /** The website's slug in the CMS, e.g. "mena-cyberwire". */
  site: string;
  fetchImpl?: CmsFetch;
  /** Extra fetch options, e.g. { next: { revalidate: 60 } } in Next.js. */
  fetchInit?: Record<string, unknown>;
  /** Give up on a request after this long. Default 3 s. */
  timeoutMs?: number;
  /** Reuse a result for this long. Default 60 s. */
  cacheMs?: number;
  /** When the CMS fails, keep serving the last good result for this long. Default 1 hour. */
  staleMs?: number;
  /** After a failure, don't ask the CMS again for this long. Default 30 s. */
  retryAfterMs?: number;
  now?: () => number;
  log?: (message: string) => void;
}

export interface CmsClient {
  enabled: boolean;
  /** Published articles, newest first. Never throws; returns [] when the CMS can't be reached. */
  listArticles(limit?: number): Promise<CmsArticle[]>;
  /** One published article, or null when it doesn't exist or the CMS can't be reached. Never throws. */
  getArticle(slug: string): Promise<CmsArticle | null>;
}

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const WEB_URL = /^https?:\/\/\S+$/i;

export function createCmsClient(options: CmsClientOptions): CmsClient {
  const base = (options.baseUrl ?? "").trim().replace(/\/+$/, "");
  const enabled = base !== "";
  const site = encodeURIComponent(options.site);
  const fetchImpl: CmsFetch = options.fetchImpl ?? ((url, init) => fetch(url, init as RequestInit));
  const timeoutMs = options.timeoutMs ?? 3_000;
  const cacheMs = options.cacheMs ?? 60_000;
  const staleMs = options.staleMs ?? 3_600_000;
  const retryAfterMs = options.retryAfterMs ?? 30_000;
  const now = options.now ?? Date.now;
  const log = options.log ?? ((message: string) => console.warn(message));
  const cache = new Map<string, { at: number; value: unknown }>();
  /** When each request last failed, so a hung CMS costs one timeout per 30 s, not one per page view. */
  const failedAt = new Map<string, number>();
  /** Requests in flight, shared by callers asking at the same moment. */
  const inFlight = new Map<string, Promise<{ ok: boolean; value?: unknown }>>();

  async function cached<T>(key: string, load: () => Promise<T>, fallback: T): Promise<T> {
    const hit = cache.get(key);
    const t = now();
    if (hit && t - hit.at < cacheMs) return hit.value as T;
    const lastResort = (): T => (hit && now() - hit.at < staleMs ? (hit.value as T) : fallback);
    const failed = failedAt.get(key);
    if (failed !== undefined && t - failed < retryAfterMs) return lastResort();

    let pending = inFlight.get(key);
    if (!pending) {
      pending = (async () => {
        try {
          const value = await load();
          cache.set(key, { at: now(), value });
          failedAt.delete(key);
          return { ok: true, value };
        } catch (err) {
          failedAt.set(key, now());
          log(`Central CMS: ${key} failed: ${err instanceof Error ? err.message : String(err)}`);
          return { ok: false };
        } finally {
          inFlight.delete(key);
        }
      })();
      inFlight.set(key, pending);
    }
    const result = await pending;
    return result.ok ? (result.value as T) : lastResort();
  }

  async function getJson(path: string): Promise<{ notFound: boolean; body: unknown }> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error(`no answer within ${timeoutMs} ms`)), timeoutMs);
    try {
      const res = await fetchImpl(`${base}${path}`, {
        ...options.fetchInit,
        headers: { accept: "application/json" },
        signal: controller.signal,
      });
      if (res.status === 404) return { notFound: true, body: null };
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.text();
      try {
        return { notFound: false, body: JSON.parse(body) };
      } catch {
        throw new Error("the response is not JSON");
      }
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    enabled,
    async listArticles(limit = 50) {
      if (!enabled) return [];
      const n = Math.min(Math.max(Math.trunc(limit) || 50, 1), 100);
      return cached(
        `articles?limit=${n}`,
        async () => {
          const { notFound, body } = await getJson(`/api/public/articles?website=${site}&limit=${n}`);
          if (notFound) throw new Error(`website "${options.site}" not found`);
          const list = isRecord(body) ? body.articles : undefined;
          if (!Array.isArray(list)) throw new Error("unexpected response");
          return list.map(toArticle).filter((a): a is CmsArticle => a !== null);
        },
        [] as CmsArticle[]
      );
    },
    async getArticle(slug) {
      if (!enabled || typeof slug !== "string" || !SLUG.test(slug)) return null;
      return cached<CmsArticle | null>(
        `article ${slug}`,
        async () => {
          const { notFound, body } = await getJson(`/api/public/articles/${slug}?website=${site}`);
          if (notFound) return null;
          return toArticle(isRecord(body) ? body.article : null);
        },
        null
      );
    },
  };
}

// ---------------------------------------------------------------------------------------------
// API rows → CmsArticle

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isoDate(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const t = Date.parse(value);
  return Number.isFinite(t) ? new Date(t).toISOString() : null;
}

function webUrl(value: unknown): string | null {
  const v = text(value);
  return WEB_URL.test(v) ? v : null;
}

function shorten(value: string, max = 280): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${(space > max / 2 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

function findSource(blocks: CmsBlock[]): CmsArticle["source"] {
  for (let i = blocks.length - 1; i >= 0; i--) {
    const block = blocks[i];
    if (block.type !== "p") continue;
    if (!/^source\s*:/i.test(inlinesToText(block.inlines))) continue;
    const links = block.inlines.filter((inline) => inline.href);
    if (links.length === 1 && links[0].href) return { name: links[0].text.trim(), url: links[0].href };
  }
  return null;
}

function toArticle(raw: unknown): CmsArticle | null {
  if (!isRecord(raw)) return null;
  const id = text(raw.id);
  const slug = text(raw.slug);
  const title = text(raw.title);
  const publishedAt = isoDate(raw.published_at);
  if (!id || !SLUG.test(slug) || !title || !publishedAt) return null;

  const blocks = htmlToBlocks(typeof raw.content === "string" ? raw.content : "");
  const plain = blocksToText(blocks);
  const firstParagraph = blocks.find((b): b is CmsTextBlock => b.type === "p");
  const excerpt = text(raw.excerpt) || shorten(firstParagraph ? inlinesToText(firstParagraph.inlines) : "");
  const words = plain.join(" ").split(/\s+/).filter(Boolean).length;
  const category =
    isRecord(raw.category) && text(raw.category.slug) && text(raw.category.name)
      ? { slug: text(raw.category.slug), name: text(raw.category.name) }
      : null;
  const tags = Array.isArray(raw.tags)
    ? raw.tags.map((tag) => (isRecord(tag) ? text(tag.name) : "")).filter(Boolean)
    : [];
  const imageUrl = webUrl(raw.featured_image);

  return {
    id,
    slug,
    title,
    excerpt,
    blocks,
    author: text(raw.author) || "Staff",
    publishedAt,
    updatedAt: isoDate(raw.updated_at),
    category,
    tags,
    imageUrl,
    imageAlt: imageUrl ? text(raw.image_alt) || null : null,
    seoTitle: text(raw.seo_title) || title,
    metaDescription: text(raw.meta_description) || excerpt,
    readMinutes: Math.max(1, Math.round(words / 200)),
    source: findSource(blocks),
  };
}

// ---------------------------------------------------------------------------------------------
// HTML → blocks

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  hellip: "…",
  bull: "•",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
  euro: "€",
  pound: "£",
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const hex = entity[1] === "x" || entity[1] === "X";
      const code = parseInt(entity.slice(hex ? 2 : 1), hex ? 16 : 10);
      const valid = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff);
      return valid ? String.fromCodePoint(code) : match;
    }
    return ENTITIES[entity.toLowerCase()] ?? match;
  });
}

/** Elements whose content is never shown. */
const DROPPED = new Set([
  "script", "style", "iframe", "noscript", "template", "svg", "math", "object", "embed",
  "head", "title", "select", "textarea", "button", "form", "canvas", "video", "audio",
]);
/** Elements that start and end a paragraph. */
const PARAGRAPHS = new Set([
  "p", "div", "section", "article", "header", "footer", "main", "aside", "figure", "figcaption",
  "pre", "table", "thead", "tbody", "tr", "td", "th", "dl", "dt", "dd", "address", "details", "summary",
]);
const HEADINGS: Record<string, "h2" | "h3"> = { h1: "h2", h2: "h2", h3: "h3", h4: "h3", h5: "h3", h6: "h3" };

const TOKEN =
  /<!--[\s\S]*?(?:-->|$)|<![^>]*>|<\?[^>]*>|<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:[^>"']|"[^"]*"|'[^']*')*)>|<|[^<]+/g;
const HREF = /(?:^|\s)href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i;

function safeHref(attrs: string): string | undefined {
  const m = HREF.exec(attrs);
  if (!m) return undefined;
  const href = decodeEntities(m[1] ?? m[2] ?? m[3] ?? "").trim();
  return WEB_URL.test(href) ? href : undefined;
}

function sameFormat(a: CmsInline, b: CmsInline): boolean {
  return a.bold === b.bold && a.italic === b.italic && a.href === b.href;
}

/** Collapses whitespace across a run of inlines, trims the ends and merges neighbours that look alike. */
function tidy(inlines: CmsInline[]): CmsInline[] {
  const out: CmsInline[] = [];
  for (const inline of inlines) {
    let t = inline.text.replace(/\s+/g, " ");
    const prev = out[out.length - 1];
    if ((!prev || prev.text.endsWith(" ")) && t.startsWith(" ")) t = t.slice(1);
    if (!t) continue;
    if (prev && sameFormat(prev, inline)) prev.text += t;
    else out.push({ ...inline, text: t });
  }
  const last = out[out.length - 1];
  if (last) {
    last.text = last.text.trimEnd();
    if (!last.text) out.pop();
  }
  return out;
}

export function htmlToBlocks(html: string): CmsBlock[] {
  const blocks: CmsBlock[] = [];
  let current: { type: CmsTextBlock["type"]; inlines: CmsInline[] } | null = null;
  let list: CmsListBlock | null = null;
  let listDepth = 0;
  let item: CmsInline[] | null = null;
  let heading: "h2" | "h3" | null = null;
  let quoteDepth = 0;
  let bold = 0;
  let italic = 0;
  const links: (string | undefined)[] = [];
  let dropTag: string | null = null;
  let dropDepth = 0;

  const flush = () => {
    if (current) {
      const inlines = tidy(current.inlines);
      if (inlines.length) blocks.push({ type: current.type, inlines });
    }
    current = null;
  };
  const flushItem = () => {
    if (item && list) {
      const inlines = tidy(item);
      if (inlines.length) list.items.push(inlines);
    }
    item = null;
  };
  const flushList = () => {
    flushItem();
    if (list && list.items.length) blocks.push(list);
    list = null;
    listDepth = 0;
  };
  const append = (value: string) => {
    const inline: CmsInline = { text: value };
    if (bold > 0) inline.bold = true;
    if (italic > 0) inline.italic = true;
    const href = links[links.length - 1];
    if (href) inline.href = href;
    if (list) {
      if (!item) item = [];
      item.push(inline);
      return;
    }
    if (!current) current = { type: heading ?? (quoteDepth > 0 ? "quote" : "p"), inlines: [] };
    current.inlines.push(inline);
  };

  for (const match of html.matchAll(TOKEN)) {
    const [token, closing, rawName, attrs = ""] = match;
    const name = rawName?.toLowerCase();

    if (dropTag) {
      if (name === dropTag) dropDepth += closing ? -1 : 1;
      if (dropDepth === 0) dropTag = null;
      continue;
    }
    if (!name) {
      if (token.startsWith("<!") || token.startsWith("<?")) continue;
      append(decodeEntities(token));
      continue;
    }
    if (!closing && DROPPED.has(name)) {
      if (!attrs.trimEnd().endsWith("/")) {
        dropTag = name;
        dropDepth = 1;
      }
      continue;
    }

    if (name === "br") {
      append(" ");
    } else if (name === "strong" || name === "b") {
      bold = Math.max(0, bold + (closing ? -1 : 1));
    } else if (name === "em" || name === "i") {
      italic = Math.max(0, italic + (closing ? -1 : 1));
    } else if (name === "a") {
      if (closing) links.pop();
      else links.push(safeHref(attrs));
    } else if (name === "ul" || name === "ol") {
      if (closing) {
        listDepth = Math.max(0, listDepth - 1);
        if (listDepth === 0) flushList();
      } else if (list) {
        listDepth++;
      } else {
        flush();
        list = { type: name, items: [] };
        listDepth = 1;
      }
    } else if (name === "li") {
      if (!list) {
        flush();
        list = { type: "ul", items: [] };
        listDepth = 1;
      }
      flushItem();
      if (!closing) item = [];
    } else if (HEADINGS[name]) {
      if (list) {
        append(" ");
        continue;
      }
      flush();
      heading = closing ? null : HEADINGS[name];
    } else if (name === "blockquote") {
      if (!list) flush();
      quoteDepth = Math.max(0, quoteDepth + (closing ? -1 : 1));
    } else if (PARAGRAPHS.has(name)) {
      if (list) append(" ");
      else flush();
    }
  }
  if (list) flushList();
  flush();
  return blocks;
}

export function inlinesToText(inlines: CmsInline[]): string {
  return inlines.map((inline) => inline.text).join("");
}

/** One plain-text string per block; list items become "• item" (or "1. item") lines. */
export function blocksToText(blocks: CmsBlock[]): string[] {
  return blocks.map((block) => {
    if (!("items" in block)) return inlinesToText(block.inlines);
    const numbered = block.type === "ol";
    return block.items.map((item, i) => `${numbered ? `${i + 1}.` : "•"} ${inlinesToText(item)}`).join("\n");
  });
}
