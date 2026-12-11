import { NextRequest, NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";
import { publicVisibilityNow } from "@/lib/public-visibility";
import {
  PUBLIC_ARTICLE_SELECT,
  PUBLIC_CORS_HEADERS,
  PublicArticleRow,
  publicError,
  publicJson,
  resolveActiveWebsite,
  serializePublicArticle,
} from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const websiteParam = searchParams.get("website");
  const categoryParam = searchParams.get("category");
  const tagParam = searchParams.get("tag");
  const searchParam = searchParams.get("search")?.trim();
  const limitRaw = Number(searchParams.get("limit") || "20");
  const offsetRaw = Number(searchParams.get("offset") || "0");

  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 100)
    : 20;
  const offset = Number.isFinite(offsetRaw)
    ? Math.max(Math.trunc(offsetRaw), 0)
    : 0;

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

  let categoryIdFilter: string | null = null;
  if (categoryParam) {
    const trimmedCat = categoryParam.trim().toLowerCase();
    const catQuery = supabase
      .from("website_categories")
      .select("id")
      .eq("website_id", website.id)
      .eq("is_active", true);

    const { data: catRow } = await (UUID_REGEX.test(trimmedCat)
      ? catQuery.eq("id", trimmedCat)
      : catQuery.eq("slug", trimmedCat)
    ).maybeSingle();

    if (!catRow) {
      return publicJson({
        website,
        articles: [],
        pagination: { total: 0, limit, offset },
      });
    }
    categoryIdFilter = catRow.id as string;
  }

  let tagArticleIds: string[] | null = null;
  if (tagParam) {
    const trimmedTag = tagParam.trim().toLowerCase();
    const tagQuery = supabase
      .from("website_tags")
      .select("id")
      .eq("website_id", website.id)
      .eq("is_active", true);

    const { data: tagRow } = await (UUID_REGEX.test(trimmedTag)
      ? tagQuery.eq("id", trimmedTag)
      : tagQuery.eq("slug", trimmedTag)
    ).maybeSingle();

    if (!tagRow) {
      return publicJson({
        website,
        articles: [],
        pagination: { total: 0, limit, offset },
      });
    }

    const { data: taggedRows } = await supabase
      .from("article_tags")
      .select("article_id")
      .eq("website_id", website.id)
      .eq("tag_id", tagRow.id);

    tagArticleIds = (taggedRows ?? []).map((r) => r.article_id as string);
    if (tagArticleIds.length === 0) {
      return publicJson({
        website,
        articles: [],
        pagination: { total: 0, limit, offset },
      });
    }
  }

  const visibleAt = publicVisibilityNow();
  let query = supabase
    .from("articles")
    .select(PUBLIC_ARTICLE_SELECT, { count: "exact" })
    .eq("website_id", website.id)
    .eq("status", "published")
    .lte("published_at", visibleAt)
    .gt("expires_at", visibleAt)
    .order("published_at", { ascending: false, nullsFirst: false })
    .range(offset, offset + limit - 1);

  if (categoryIdFilter) {
    query = query.eq("category_id", categoryIdFilter);
  }
  if (tagArticleIds) {
    query = query.in("id", tagArticleIds);
  }
  if (searchParam) {
    const safeSearch = searchParam.replace(/[,%()]/g, " ");
    query = query.or(`title.ilike.%${safeSearch}%,excerpt.ilike.%${safeSearch}%`);
  }

  const { data, count, error } = await query;

  if (error) {
    return publicError("Failed to fetch published articles.", 500);
  }

  const articles = ((data ?? []) as PublicArticleRow[]).map((row) =>
    serializePublicArticle(row, website)
  );

  return publicJson({
    website,
    articles,
    pagination: {
      total: count ?? articles.length,
      limit,
      offset,
    },
  });
}
