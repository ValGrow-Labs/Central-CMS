import { NextResponse } from "next/server";
import { createPublicClient } from "@/lib/supabase/public";
import { PUBLIC_CORS_HEADERS } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: PUBLIC_CORS_HEADERS });
}

export async function GET() {
  const checkedAt = new Date().toISOString();

  try {
    const supabase = createPublicClient();
    const { count, error } = await supabase
      .from("websites")
      .select("id", { count: "exact", head: true })
      .eq("is_active", true);

    if (error) {
      return NextResponse.json(
        {
          status: "Failed",
          checkedAt,
          error: error.message,
        },
        { status: 503, headers: PUBLIC_CORS_HEADERS }
      );
    }

    return NextResponse.json(
      {
        status: "Connected",
        checkedAt,
        activeWebsites: count ?? 0,
      },
      {
        status: 200,
        headers: {
          ...PUBLIC_CORS_HEADERS,
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        status: "Failed",
        checkedAt,
        error: err instanceof Error ? err.message : "Connection check failed.",
      },
      { status: 503, headers: PUBLIC_CORS_HEADERS }
    );
  }
}
