import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const websiteId = searchParams.get("website_id");
  const search = searchParams.get("search")?.trim();

  let query = auth.supabase
    .from("media_assets")
    .select("*")
    .order("created_at", { ascending: false });

  if (websiteId) query = query.eq("website_id", websiteId);
  if (search) {
    const safeSearch = search.replace(/[,%()]/g, " ");
    query = query.or(
      `file_name.ilike.%${safeSearch}%,alt_text.ilike.%${safeSearch}%`
    );
  }

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ media: data ?? [] });
}

export async function POST(request: NextRequest) {
  const formData = await request.formData().catch(() => null);
  if (!formData) {
    return NextResponse.json({ error: "Multipart form data expected." }, { status: 400 });
  }

  const file = formData.get("file");
  const websiteId = String(formData.get("website_id") ?? "").trim();
  const altText = String(formData.get("alt_text") ?? "").trim() || null;

  if (!(file instanceof File) || !websiteId) {
    return NextResponse.json(
      { error: "file and website_id are required." },
      { status: 400 }
    );
  }

  const auth = await requireAuthorizedAdmin(websiteId);
  if (!auth.ok) return auth.response;

  const bucket = process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "article-images";
  const ext = file.name.split(".").pop()?.toLowerCase() || "png";
  const base = slugify(file.name.replace(/\.[^.]+$/, "")) || "image";
  const filePath = `${websiteId}/${Date.now()}-${base}.${ext}`;

  const { error: uploadError } = await auth.supabase.storage
    .from(bucket)
    .upload(filePath, file, { cacheControl: "3600", upsert: false });

  if (uploadError) {
    return NextResponse.json({ error: uploadError.message }, { status: 400 });
  }

  const { data: urlData } = auth.supabase.storage.from(bucket).getPublicUrl(filePath);

  const { data, error } = await auth.supabase
    .from("media_assets")
    .insert({
      website_id: websiteId,
      file_name: file.name,
      storage_path: filePath,
      public_url: urlData.publicUrl,
      mime_type: file.type || null,
      file_size: file.size,
      alt_text: altText,
      uploaded_by: auth.user.id,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ media: data }, { status: 201 });
}
