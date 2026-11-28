import { NextRequest, NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const websiteId = searchParams.get("website_id");
  const auth = await requireAuthorizedAdmin(websiteId || undefined, ["admin"]);
  if (!auth.ok) return auth.response;

  let query = auth.supabase.from("website_settings").select("*");
  if (websiteId) query = query.eq("website_id", websiteId);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ settings: data ?? [] });
}

export async function PATCH(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const websiteId = typeof body.website_id === "string" ? body.website_id.trim() : "";
  if (!websiteId) {
    return NextResponse.json({ error: "website_id is required." }, { status: 400 });
  }

  const auth = await requireAuthorizedAdmin(websiteId, ["admin"]);
  if (!auth.ok) return auth.response;

  if (body.website && typeof body.website === "object") {
    const w = body.website as Record<string, unknown>;
    const websiteUpdates: Record<string, unknown> = {
      updated_at: new Date().toISOString(),
    };
    if (typeof w.name === "string" && w.name.trim()) websiteUpdates.name = w.name.trim();
    if (typeof w.primary_domain === "string" && w.primary_domain.trim()) {
      websiteUpdates.primary_domain = w.primary_domain.trim().toLowerCase();
    }
    if ("description" in w) {
      websiteUpdates.description =
        typeof w.description === "string" ? w.description.trim() || null : null;
    }
    if ("logo_url" in w) {
      websiteUpdates.logo_url =
        typeof w.logo_url === "string" ? w.logo_url.trim() || null : null;
    }
    if (typeof w.is_active === "boolean") websiteUpdates.is_active = w.is_active;

    const { error: siteError } = await auth.supabase
      .from("websites")
      .update(websiteUpdates)
      .eq("id", websiteId);
    if (siteError) {
      return NextResponse.json({ error: siteError.message }, { status: 400 });
    }
  }

  let savedSettings = null;
  if (body.settings && typeof body.settings === "object") {
    const { data, error: settingsError } = await auth.supabase
      .from("website_settings")
      .upsert(
        {
          website_id: websiteId,
          settings: body.settings,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "website_id" }
      )
      .select("*")
      .single();

    if (settingsError) {
      return NextResponse.json({ error: settingsError.message }, { status: 400 });
    }
    savedSettings = data;
  }

  return NextResponse.json({ ok: true, settings: savedSettings });
}
