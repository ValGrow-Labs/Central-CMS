import { NextResponse } from "next/server";
import { SupabaseClient } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/lib/supabase/server";
import {
  buildArticleStructuredData,
  extractArticleContentText,
  normalizeWebsiteSlugParam,
} from "@/lib/utils";
import { ArticleStructuredData } from "@/lib/types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const PUBLIC_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export function publicJson(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: {
      ...PUBLIC_CORS_HEADERS,
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}

export function publicError(message: string, status = 400) {
  return NextResponse.json(
    { error: message },
    { status, headers: PUBLIC_CORS_HEADERS }
  );
}

export interface PublicWebsiteRow {
  id: string;
  name: string;
  slug: string;
  primary_domain: string;
  description: string | null;
  logo_url: string | null;
}

export async function resolveActiveWebsite(
  supabase: SupabaseClient,
  websiteParam: string | null
): Promise<PublicWebsiteRow | null> {
  if (!websiteParam) return null;
  const trimmed = websiteParam
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "");

  if (!trimmed) return null;

  let query = supabase
    .from("websites")
    .select("id, name, slug, primary_domain, description, logo_url")
    .eq("is_active", true);

  if (UUID_REGEX.test(trimmed)) {
    query = query.eq("id", trimmed);
  } else if (trimmed.includes(".")) {
    const domain = trimmed.toLowerCase();
    const { data: primaryMatch } = await query.eq("primary_domain", domain).maybeSingle();
    if (primaryMatch) return primaryMatch as PublicWebsiteRow;

    const { data: domainRow } = await supabase
      .from("website_domains")
      .select("website_id")
      .eq("domain", domain)
      .eq("is_active", true)
      .maybeSingle();

    if (!domainRow) return null;
    const { data: fallbackSite } = await supabase
      .from("websites")
      .select("id, name, slug, primary_domain, description, logo_url")
      .eq("id", domainRow.website_id)
      .eq("is_active", true)
      .maybeSingle();
    return (fallbackSite as PublicWebsiteRow | null) ?? null;
  } else {
    query = query.eq("slug", normalizeWebsiteSlugParam(trimmed));
  }

  const { data, error } = await query.maybeSingle();
  if (error || !data) return null;
  return data as PublicWebsiteRow;
}

export interface PublicTagItem {
  id: string;
  name: string;
  slug: string;
}

export interface PublicArticleRow {
  id: string;
  website_id: string;
  category_id: string | null;
  title: string;
  slug: string;
  excerpt: string | null;
  content: unknown;
  featured_image: string | null;
  image_alt: string | null;
  author: string | null;
  seo_title: string | null;
  meta_description: string | null;
  canonical_url: string | null;
  og_title: string | null;
  og_description: string | null;
  og_image: string | null;
  twitter_title: string | null;
  twitter_description: string | null;
  structured_data: ArticleStructuredData | null;
  allow_indexing: boolean;
  include_in_sitemap: boolean;
  published_at: string | null;
  updated_at: string;
  website_categories?:
    | { id: string; name: string; slug: string }
    | Array<{ id: string; name: string; slug: string }>
    | null;
  article_tags?: Array<{
    website_tags:
      | { id: string; name: string; slug: string; is_active: boolean }
      | Array<{ id: string; name: string; slug: string; is_active: boolean }>
      | null;
  }> | null;
}

export const PUBLIC_ARTICLE_SELECT = `
  id,
  website_id,
  category_id,
  title,
  slug,
  excerpt,
  content,
  featured_image,
  image_alt,
  author,
  seo_title,
  meta_description,
  canonical_url,
  og_title,
  og_description,
  og_image,
  twitter_title,
  twitter_description,
  structured_data,
  allow_indexing,
  include_in_sitemap,
  published_at,
  updated_at,
  website_categories!articles_category_id_fkey ( id, name, slug ),
  article_tags (
    website_tags ( id, name, slug, is_active )
  )
`;

export function serializePublicArticle(
  row: PublicArticleRow,
  website: PublicWebsiteRow
) {
  const rawCat = Array.isArray(row.website_categories)
    ? row.website_categories[0] ?? null
    : row.website_categories ?? null;

  const tags: PublicTagItem[] = (row.article_tags ?? [])
    .map((entry) =>
      Array.isArray(entry.website_tags)
        ? entry.website_tags[0] ?? null
        : entry.website_tags
    )
    .filter(
      (tag): tag is { id: string; name: string; slug: string; is_active: boolean } =>
        Boolean(tag && tag.is_active)
    )
    .map((tag) => ({ id: tag.id, name: tag.name, slug: tag.slug }));

  const resolvedTitle = row.seo_title || row.title;
  const resolvedDescription = row.meta_description || row.excerpt || null;
  const resolvedOgImage = row.og_image || row.featured_image || null;
  const defaultCanonical = `https://${website.primary_domain}/articles/${row.slug}`;

  return {
    id: row.id,
    website_id: row.website_id,
    category_id: row.category_id,
    title: row.title,
    slug: row.slug,
    excerpt: row.excerpt,
    content: extractArticleContentText(row.content),
    featured_image: row.featured_image,
    image_alt: row.image_alt,
    author: row.author,
    seo_title: resolvedTitle,
    meta_description: resolvedDescription,
    canonical_url: row.canonical_url || defaultCanonical,
    og_title: row.og_title || resolvedTitle,
    og_description: row.og_description || resolvedDescription,
    og_image: resolvedOgImage,
    twitter_title: row.twitter_title || row.og_title || resolvedTitle,
    twitter_description:
      row.twitter_description || row.og_description || resolvedDescription,
    allow_indexing: row.allow_indexing ?? true,
    include_in_sitemap: row.include_in_sitemap ?? true,
    structured_data: buildArticleStructuredData(row, website),
    seo: {
      title: resolvedTitle,
      description: resolvedDescription,
      canonical_url: row.canonical_url || defaultCanonical,
      allow_indexing: row.allow_indexing ?? true,
      include_in_sitemap: row.include_in_sitemap ?? true,
      image: row.featured_image,
      image_alt: row.image_alt,
      open_graph: {
        title: row.og_title || resolvedTitle,
        description: row.og_description || resolvedDescription,
        image: resolvedOgImage,
      },
      twitter: {
        title: row.twitter_title || row.og_title || resolvedTitle,
        description:
          row.twitter_description || row.og_description || resolvedDescription,
        image: resolvedOgImage,
      },
    },
    published_at: row.published_at,
    updated_at: row.updated_at,
    category: rawCat,
    tags,
    website: {
      id: website.id,
      name: website.name,
      slug: website.slug,
      primary_domain: website.primary_domain,
    },
  };
}

export async function requireAuthorizedAdmin(
  websiteId?: string,
  allowedRoles: string[] = ["admin", "editor"]
) {
  const supabase = createServerSupabase();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      ok: false as const,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("id, role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (profileError || !profile || !profile.is_active) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Forbidden: inactive or missing user profile." },
        { status: 403 }
      ),
    };
  }

  if (profile.role === "super_admin") {
    return { ok: true as const, supabase, user, profile, isSuperAdmin: true };
  }

  if (websiteId) {
    const { data: membership } = await supabase
      .from("website_memberships")
      .select("role, is_active")
      .eq("user_id", user.id)
      .eq("website_id", websiteId)
      .eq("is_active", true)
      .in("role", allowedRoles)
      .maybeSingle();

    if (!membership) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { error: "Forbidden: insufficient role for target website." },
          { status: 403 }
        ),
      };
    }
  } else {
    const { data: memberships } = await supabase
      .from("website_memberships")
      .select("website_id")
      .eq("user_id", user.id)
      .eq("is_active", true)
      .in("role", allowedRoles)
      .limit(1);

    if (!memberships || memberships.length === 0) {
      return {
        ok: false as const,
        response: NextResponse.json(
          { error: "Forbidden: no active editorial membership." },
          { status: 403 }
        ),
      };
    }
  }

  return { ok: true as const, supabase, user, profile, isSuperAdmin: false };
}
