import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";
import { slugify } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireAuthorizedAdmin();
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(request.url);
  const websiteId = searchParams.get("website_id");

  let query = auth.supabase
    .from("website_tags")
    .select("*")
    .order("name", { ascending: true });

  if (websiteId) query = query.eq("website_id", websiteId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ tags: data ?? [] });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const websiteId = typeof body.website_id === "string" ? body.website_id.trim() : "";
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const slug = slugify(
    typeof body.slug === "string" && body.slug.trim() ? body.slug : name
  );

  if (!websiteId || !name || !slug) {
    return NextResponse.json(
      { error: "website_id, name, and slug are required." },
      { status: 400 }
    );
  }

  const auth = await requireAuthorizedAdmin(websiteId);
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("website_tags")
    .insert({
      website_id: websiteId,
      name,
      slug,
      description:
        typeof body.description === "string" ? body.description.trim() || null : null,
      is_active: true,
    })
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ tag: data }, { status: 201 });
}
