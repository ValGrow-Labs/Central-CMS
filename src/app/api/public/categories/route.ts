import { NextRequest, NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";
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
    return publicError("Query parameter 'website' (slug, domain, or UUID) is required.", 400);
  }

  const supabase = createPublicClient();
  const website = await resolveActiveWebsite(supabase, websiteParam);

  if (!website) {
    return publicError("Active website not found.", 404);
  }

  const { data, error } = await supabase
    .from("website_categories")
    .select("id, website_id, name, slug, description, display_order")
    .eq("website_id", website.id)
    .eq("is_active", true)
    .order("display_order", { ascending: true })
    .order("name", { ascending: true });

  if (error) {
    return publicError("Failed to fetch categories.", 500);
  }

  return publicJson({
    website,
    categories: data ?? [],
  });
}
