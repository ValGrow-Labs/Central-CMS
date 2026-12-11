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

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}

export async function GET(
  request: NextRequest,
  context: { params: { slug: string } }
) {
  const { searchParams } = new URL(request.url);
  const websiteParam = searchParams.get("website");
  const slug = context.params.slug?.trim();

  if (!websiteParam) {
    return publicError(
      "Query parameter 'website' (slug, domain, or UUID) is required.",
      400
    );
  }
  if (!slug) {
    return publicError("Article slug is required.", 400);
  }

  const supabase = createPublicClient();
  const website = await resolveActiveWebsite(supabase, websiteParam);

  if (!website) {
    return publicError("Active website not found.", 404);
  }

  const visibleAt = publicVisibilityNow();
  const { data, error } = await supabase
    .from("articles")
    .select(PUBLIC_ARTICLE_SELECT)
    .eq("website_id", website.id)
    .eq("slug", slug)
    .eq("status", "published")
    .lte("published_at", visibleAt)
    .gt("expires_at", visibleAt)
    .maybeSingle();

  if (error) {
    return publicError("Failed to fetch article.", 500);
  }

  if (!data) {
    return publicError("Published article not found.", 404);
  }

  return publicJson({
    website,
    article: serializePublicArticle(data as PublicArticleRow, website),
  });
}
