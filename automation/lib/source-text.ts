import { USER_AGENT, stripHtml } from "./feeds.ts";
import type { FeedItem } from "./types.ts";

const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_CHARS = 30_000;
const NOISE = /<(script|style|noscript|nav|header|footer|aside|form|svg|iframe|template)\b[\s\S]*?<\/\1\s*>/gi;

function region(html: string, tag: string): string | null {
  const match = html.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*)<\\/${tag}\\s*>`, "i"));
  return match ? match[1] : null;
}

/** The readable text of an article page: paragraphs of <article>, else <main>, else <body>. */
export function extractMainText(html: string): string {
  const clean = html.replace(/<!--[\s\S]*?-->/g, " ").replace(NOISE, " ");
  const area = region(clean, "article") ?? region(clean, "main") ?? region(clean, "body") ?? clean;
  const paragraphs = [...area.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p\s*>/gi)].map((m) => stripHtml(m[1])).filter(Boolean);
  const fromParagraphs = paragraphs.join("\n\n");
  const text = fromParagraphs.length >= 200 ? fromParagraphs : stripHtml(area);
  return text.slice(0, MAX_CHARS);
}

/**
 * Fetches the source page and returns its main text, or null when it can't be used:
 * any error, a non-HTML response, or a Google News page (headline only).
 */
export async function fetchSourceText(
  url: string,
  opts: { timeoutMs?: number; fetchImpl?: typeof fetch } = {}
): Promise<string | null> {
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
      fetchImpl(url, {
        signal: controller.signal,
        redirect: "follow",
        headers: { "user-agent": USER_AGENT, accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5" },
      }),
      timeout,
    ]);
    if (!res.ok) return null;
    const finalUrl = res.url || url;
    if (new URL(finalUrl).hostname.toLowerCase() === "news.google.com") return null;
    const type = res.headers.get("content-type") ?? "";
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) return null;
    const html = await Promise.race([res.text(), timeout]);
    const text = extractMainText(html);
    return text === "" ? null : text;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Too little to write from: almost no page text and a short feed summary. */
export function isTooThin(item: FeedItem, sourceText: string | null): boolean {
  return (sourceText?.length ?? 0) < 500 && item.summary.length < 200;
}
