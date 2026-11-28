import { Article, Website } from "./types";

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/['’"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr.includes("T") ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(dateStr: string | null | undefined): string {
  if (!dateStr) return "—";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr;
  return parsed.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function toDateInputValue(dateStr: string | null | undefined): string {
  if (!dateStr) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return dateStr.slice(0, 10);
  return parsed.toISOString().slice(0, 10);
}

export function toDateTimeLocalValue(dateStr: string | null | undefined): string {
  if (!dateStr) return "";
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) return "";
  const offsetMs = parsed.getTimezoneOffset() * 60000;
  return new Date(parsed.getTime() - offsetMs).toISOString().slice(0, 16);
}

export function todayISODate(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Existing rows in `public.articles.content` (jsonb) store an HTML string,
 * while future records may store either a JSON string or structured object.
 */
export function extractArticleContentText(content: unknown): string {
  if (typeof content === "string") return content;
  if (content && typeof content === "object") {
    const record = content as Record<string, unknown>;
    if (typeof record.html === "string") return record.html;
    if (typeof record.body === "string") return record.body;
    if (typeof record.text === "string") return record.text;
    if (Object.keys(record).length === 0) return "";
    return JSON.stringify(content, null, 2);
  }
  return "";
}

export function stripHtmlToPreviewText(htmlOrText: string, maxLength = 260): string {
  const withoutTags = htmlOrText
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (withoutTags.length <= maxLength) return withoutTags;
  return `${withoutTags.slice(0, maxLength).trimEnd()}...`;
}

/**
 * Canonical route slug aliases for the 5 managed websites.
 * DB stores `mena-cyberwire` while URL paths may use `/dashboard/websites/mena-cyber-wire`.
 */
const SLUG_ALIASES: Record<string, string> = {
  "mena-cyber-wire": "mena-cyberwire",
};

const ROUTE_SLUG_MAP: Record<string, string> = {
  "mena-cyberwire": "mena-cyber-wire",
};

export function normalizeWebsiteSlugParam(slugParam: string): string {
  const lower = slugParam.trim().toLowerCase();
  return SLUG_ALIASES[lower] ?? lower;
}

export function getWebsiteDashboardPath(website: Pick<Website, "slug">): string {
  const routeSlug = ROUTE_SLUG_MAP[website.slug] ?? website.slug;
  return `/dashboard/websites/${routeSlug}`;
}

export function findWebsiteBySlugParam(
  websites: Website[],
  slugParam: string
): Website | undefined {
  const normalized = normalizeWebsiteSlugParam(slugParam);
  return websites.find(
    (w) => w.slug.toLowerCase() === normalized || w.slug.toLowerCase() === slugParam.trim().toLowerCase()
  );
}

export function getWebsiteInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function buildArticleStructuredData(
  article: Pick<
    Article,
    "title" | "slug" | "excerpt" | "featured_image" | "author" | "published_at" | "updated_at" | "structured_data" | "canonical_url"
  >,
  website: Pick<Website, "name" | "primary_domain" | "logo_url">
) {
  const sd = article.structured_data ?? {};
  const baseUrl = `https://${website.primary_domain}`;
  const articleUrl = article.canonical_url || `${baseUrl}/articles/${article.slug}`;

  return {
    "@context": "https://schema.org",
    "@type": sd.schema_type || "NewsArticle",
    headline: sd.headline || article.title,
    description: article.excerpt || undefined,
    image: article.featured_image ? [article.featured_image] : undefined,
    datePublished: article.published_at || undefined,
    dateModified: article.updated_at,
    articleSection: sd.section || undefined,
    keywords: sd.keywords || undefined,
    author: {
      "@type": "Person",
      name: sd.author_name || article.author || "Editorial Desk",
    },
    publisher: {
      "@type": "Organization",
      name: sd.publisher_name || website.name,
      logo: website.logo_url
        ? { "@type": "ImageObject", url: website.logo_url }
        : undefined,
    },
    mainEntityOfPage: {
      "@type": "WebPage",
      "@id": articleUrl,
    },
  };
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}
