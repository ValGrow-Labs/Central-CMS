import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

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
    .from("media_assets")
    .select("id, website_id")
    .eq("id", context.params.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
  }

  const auth = await requireAuthorizedAdmin(existing.website_id as string);
  if (!auth.ok) return auth.response;

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  };
  if ("alt_text" in body) {
    updates.alt_text = typeof body.alt_text === "string" ? body.alt_text.trim() || null : null;
  }
  if ("caption" in body) {
    updates.caption = typeof body.caption === "string" ? body.caption.trim() || null : null;
  }
  if (typeof body.file_name === "string" && body.file_name.trim()) {
    updates.file_name = body.file_name.trim();
  }

  const { data, error } = await auth.supabase
    .from("media_assets")
    .update(updates)
    .eq("id", context.params.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ media: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const initialAuth = await requireAuthorizedAdmin();
  if (!initialAuth.ok) return initialAuth.response;

  const { data: existing } = await initialAuth.supabase
    .from("media_assets")
    .select("id, website_id, storage_path")
    .eq("id", context.params.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Media asset not found." }, { status: 404 });
  }

  const auth = await requireAuthorizedAdmin(existing.website_id as string);
  if (!auth.ok) return auth.response;

  const bucket = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "article-images";
  await auth.supabase.storage.from(bucket).remove([existing.storage_path as string]);

  const { error } = await auth.supabase
    .from("media_assets")
    .delete()
    .eq("id", context.params.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return new NextResponse(null, { status: 204 });
}
