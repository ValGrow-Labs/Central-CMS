import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const websiteId = searchParams.get("website_id");
  const status = searchParams.get("status");
  const search = searchParams.get("search")?.trim();
  const limitRaw = Number(searchParams.get("limit") || "50");
  const offsetRaw = Number(searchParams.get("offset") || "0");

  const limit = Number.isFinite(limitRaw)
    ? Math.min(Math.max(Math.trunc(limitRaw), 1), 200)
    : 50;
  const offset = Number.isFinite(offsetRaw)
    ? Math.max(Math.trunc(offsetRaw), 0)
    : 0;

  let query = auth.supabase
    .from("articles")
    .select("*", { count: "exact" })
    .order("updated_at", { ascending: false })
    .range(offset, offset + limit - 1);

  if (websiteId) query = query.eq("website_id", websiteId);
  if (status) query = query.eq("status", status);
  if (search) {
    const safeSearch = search.replace(/[,%()]/g, " ");
    query = query.or(`title.ilike.%${safeSearch}%,slug.ilike.%${safeSearch}%`);
  }

  const { data, count, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({
    articles: data ?? [],
    pagination: { total: count ?? (data?.length ?? 0), limit, offset },
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const websiteId = typeof body.website_id === "string" ? body.website_id.trim() : "";
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const slug = slugify(
    typeof body.slug === "string" && body.slug.trim() ? body.slug : title
  );

  if (!websiteId || !title || !slug) {
    return NextResponse.json(
      { error: "website_id, title, and slug are required." },
      { status: 400 }
    );
  }

  const auth = await requireAuthorizedAdmin(websiteId);
  if (!auth.ok) return auth.response;

  // New articles start as draft or pending_review. Publication fields (published_at,
  // expires_at, approval columns) are owned by the database publication guard (P2-002).
  const status = typeof body.status === "string" ? body.status : "draft";
  if (status !== "draft" && status !== "pending_review") {
    return NextResponse.json(
      { error: "New articles must start as draft or pending_review." },
      { status: 400 }
    );
  }

  const { data, error } = await auth.supabase
    .from("articles")
    .insert({
      website_id: websiteId,
      category_id:
        typeof body.category_id === "string" && body.category_id ? body.category_id : null,
      title,
      slug,
      excerpt: typeof body.excerpt === "string" ? body.excerpt : null,
      content: body.content ?? "",
      featured_image:
        typeof body.featured_image === "string" && body.featured_image
          ? body.featured_image
          : null,
      image_alt: typeof body.image_alt === "string" ? body.image_alt : null,
      author: typeof body.author === "string" ? body.author : null,
      seo_title: typeof body.seo_title === "string" ? body.seo_title : null,
      meta_description:
        typeof body.meta_description === "string" ? body.meta_description : null,
      canonical_url:
        typeof body.canonical_url === "string" && body.canonical_url
          ? body.canonical_url
          : null,
      og_title: typeof body.og_title === "string" ? body.og_title : null,
      og_description:
        typeof body.og_description === "string" ? body.og_description : null,
      og_image:
        typeof body.og_image === "string" && body.og_image ? body.og_image : null,
      twitter_title: typeof body.twitter_title === "string" ? body.twitter_title : null,
      twitter_description:
        typeof body.twitter_description === "string" ? body.twitter_description : null,
      structured_data:
        body.structured_data && typeof body.structured_data === "object"
          ? body.structured_data
          : {},
      allow_indexing: typeof body.allow_indexing === "boolean" ? body.allow_indexing : true,
      include_in_sitemap:
        typeof body.include_in_sitemap === "boolean" ? body.include_in_sitemap : true,
      status,
      scheduled_at:
        typeof body.scheduled_at === "string" && body.scheduled_at
          ? body.scheduled_at
          : null,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (Array.isArray(body.tag_ids) && body.tag_ids.length > 0 && data) {
    const tagRows = body.tag_ids
      .filter((tid): tid is string => typeof tid === "string" && tid.length > 0)
      .map((tagId) => ({
        article_id: data.id as string,
        tag_id: tagId,
        website_id: websiteId,
      }));
    if (tagRows.length > 0) {
      await auth.supabase.from("article_tags").insert(tagRows);
    }
  }

  return NextResponse.json({ article: data }, { status: 201 });
}
