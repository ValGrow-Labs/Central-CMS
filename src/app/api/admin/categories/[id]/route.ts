import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";
import { slugify } from "@/lib/utils";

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
    .from("website_categories")
    .select("id, website_id")
    .eq("id", context.params.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Category not found." }, { status: 404 });
  }

  const auth = await requireAuthorizedAdmin(existing.website_id as string, ["admin"]);
  if (!auth.ok) return auth.response;

  const updates: Record<string, unknown> = {};
  if (typeof body.name === "string" && body.name.trim()) {
    updates.name = body.name.trim();
  }
  if (typeof body.slug === "string" && body.slug.trim()) {
    updates.slug = slugify(body.slug);
  }
  if ("description" in body) {
    updates.description = typeof body.description === "string" ? body.description.trim() || null : null;
  }
  if (typeof body.display_order === "number") {
    updates.display_order = body.display_order;
  }
  if (typeof body.is_active === "boolean") {
    updates.is_active = body.is_active;
  }

  const { data, error } = await auth.supabase
    .from("website_categories")
    .update(updates)
    .eq("id", context.params.id)
    .select("*")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ category: data });
}

export async function DELETE(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const initialAuth = await requireAuthorizedAdmin();
  if (!initialAuth.ok) return initialAuth.response;

  const { data: existing } = await initialAuth.supabase
    .from("website_categories")
    .select("id, website_id")
    .eq("id", context.params.id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Category not found." }, { status: 404 });
  }

  const auth = await requireAuthorizedAdmin(existing.website_id as string, ["admin"]);
  if (!auth.ok) return auth.response;

  const { error } = await auth.supabase
    .from("website_categories")
    .delete()
    .eq("id", context.params.id);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return new NextResponse(null, { status: 204 });
}
