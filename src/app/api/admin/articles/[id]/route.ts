import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

const ALLOWED_ARTICLE_FIELDS = [
  "website_id",
  "category_id",
  "title",
  "slug",
  "excerpt",
  "content",
  "featured_image",
  "image_alt",
  "author",
  "seo_title",
  "meta_description",
  "canonical_url",
  "og_title",
  "og_description",
  "og_image",
  "twitter_title",
  "twitter_description",
  "structured_data",
  "allow_indexing",
  "include_in_sitemap",
  "status",
  "scheduled_at",
  "published_at",
] as const;

export async function GET(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const auth = await requireAuthorizedAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("articles")
    .select("*")
    .eq("id", context.params.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }

  return NextResponse.json({ article: data });
}

export async function PATCH(
  request: NextRequest,
  context: { params: { id: string } }
) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const initialAuth = await requireAuthorizedAdmin();
  if (!initialAuth.ok) return initialAuth.response;

  const { data: existing } = await initialAuth.supabase
    .from("articles")
    .select("id, website_id, status, published_at")
    .eq("id", context.params.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }

  const targetWebsiteId =
    typeof body.website_id === "string" && body.website_id
      ? body.website_id
      : (existing.website_id as string);

  const auth = await requireAuthorizedAdmin(targetWebsiteId);
  if (!auth.ok) return auth.response;

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };

  for (const field of ALLOWED_ARTICLE_FIELDS) {
    if (field in body) {
      updates[field] = body[field];
    }
  }

  if (updates.status === "published" && !updates.published_at && !existing.published_at) {
    updates.published_at = new Date().toISOString();
  }

  const { data, error } = await auth.supabase
    .from("articles")
    .update(updates)
    .eq("id", context.params.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (Array.isArray(body.tag_ids)) {
    await auth.supabase
      .from("article_tags")
      .delete()
      .eq("article_id", context.params.id);

    const tagRows = body.tag_ids
      .filter((tid): tid is string => typeof tid === "string" && tid.length > 0)
      .map((tagId) => ({
        article_id: context.params.id,
        tag_id: tagId,
        website_id: targetWebsiteId,
      }));
    if (tagRows.length > 0) {
      await auth.supabase.from("article_tags").insert(tagRows);
    }
  }

  return NextResponse.json({ article: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const initialAuth = await requireAuthorizedAdmin();
  if (!initialAuth.ok) return initialAuth.response;

  const { data: existing } = await initialAuth.supabase
    .from("articles")
    .select("id, website_id")
    .eq("id", context.params.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Article not found." }, { status: 404 });
  }

  const auth = await requireAuthorizedAdmin(existing.website_id as string);
  if (!auth.ok) return auth.response;

  const { error } = await auth.supabase
    .from("articles")
    .delete()
    .eq("id", context.params.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return new NextResponse(null, { status: 204 });
}
