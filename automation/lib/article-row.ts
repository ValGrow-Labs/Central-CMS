import { PROMPT_VERSION } from "./claude.ts";
import { sanitizeArticleHtml } from "./html.ts";
import type { DraftInput, DraftOutput } from "./types.ts";

const META_DESCRIPTION_MAX = 160;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url);
    return protocol === "http:" || protocol === "https:";
  } catch {
    return false;
  }
}

function truncate(text: string, max: number): string {
  const clean = text.trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function sourceLine(url: string, publisher: string): string {
  const name = escapeHtml(publisher);
  if (!isWebUrl(url)) return `<p>Source: ${name}</p>`;
  return `<p>Source: <a href="${escapeHtml(url)}" rel="nofollow noopener" target="_blank">${name}</a></p>`;
}

/** A row ready to insert into public.articles: an AI draft waiting for review. */
export function buildArticleRow(input: DraftInput, draft: DraftOutput, slug: string, model: string): Record<string, unknown> {
  const { site, item } = input;
  const title = draft.title.trim();
  const excerpt = draft.excerpt.trim();
  const author = site.defaultAuthor;
  const category = draft.category_slug ? site.categories.find((c) => c.slug === draft.category_slug) : undefined;
  return {
    website_id: site.websiteId,
    category_id: category?.id ?? null,
    title,
    slug,
    excerpt,
    content: sanitizeArticleHtml(draft.content_html) + sourceLine(item.url, item.publisher),
    author,
    seo_title: draft.seo_title.trim() || title,
    meta_description: truncate(draft.meta_description || excerpt, META_DESCRIPTION_MAX),
    og_title: title,
    og_description: excerpt,
    twitter_title: title,
    twitter_description: excerpt,
    structured_data: {
      schema_type: "NewsArticle",
      headline: title,
      publisher_name: site.name,
      author_name: author,
      focus_keyword: draft.focus_keyword.trim(),
    },
    allow_indexing: true,
    include_in_sitemap: true,
    status: "pending_review",
    generation_meta: { created_by: "backend", model, prompt_version: PROMPT_VERSION, ai_generated: true },
  };
}
