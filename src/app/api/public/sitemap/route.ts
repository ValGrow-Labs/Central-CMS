import { NextRequest, NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";
import { publicVisibilityNow } from "@/lib/public-visibility";
import {
  PUBLIC_CORS_HEADERS,
  publicError,
  publicJson,
  resolveActiveWebsite,
} from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const websiteParam = searchParams.get("website");

  if (!websiteParam) {
    return publicError(
      "Query parameter 'website' (slug, domain, or UUID) is required.",
      400
    );
  }

  const supabase = createPublicClient();
  const website = await resolveActiveWebsite(supabase, websiteParam);

  if (!website) {
    return publicError("Active website not found.", 404);
  }

  const visibleAt = publicVisibilityNow();
  const [articlesRes, categoriesRes, tagsRes] = await Promise.all([
    supabase
      .from("articles")
      .select(
        "slug, canonical_url, published_at, updated_at, seo_title, featured_image, image_alt, allow_indexing, include_in_sitemap"
      )
      .eq("website_id", website.id)
      .eq("status", "published")
      .lte("published_at", visibleAt)
      .gt("expires_at", visibleAt)
      .eq("include_in_sitemap", true)
      .eq("allow_indexing", true)
      .order("published_at", { ascending: false, nullsFirst: false }),
    supabase
      .from("website_categories")
      .select("name, slug")
      .eq("website_id", website.id)
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    supabase
      .from("website_tags")
      .select("name, slug")
      .eq("website_id", website.id)
      .eq("is_active", true)
      .order("name", { ascending: true }),
  ]);

  if (articlesRes.error || categoriesRes.error || tagsRes.error) {
    return publicError("Failed to fetch sitemap data.", 500);
  }

  const baseUrl = `https://${website.primary_domain}`;

  return publicJson({
    website,
    base_url: baseUrl,
    categories: (categoriesRes.data ?? []).map((cat) => ({
      name: cat.name,
      slug: cat.slug,
      url: `${baseUrl}/category/${cat.slug}`,
    })),
    tags: (tagsRes.data ?? []).map((tag) => ({
      name: tag.name,
      slug: tag.slug,
      url: `${baseUrl}/tag/${tag.slug}`,
    })),
    articles: (articlesRes.data ?? []).map((art) => ({
      slug: art.slug,
      url: art.canonical_url || `${baseUrl}/articles/${art.slug}`,
      published_at: art.published_at,
      updated_at: art.updated_at,
      seo_title: art.seo_title,
      featured_image: art.featured_image,
      image_alt: art.image_alt,
    })),
  });
}
