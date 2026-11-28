import { NextResponse } from "next/server";
import { requireAuthorizedAdmin } from "@/lib/api-helpers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireAuthorizedAdmin();
  if (!auth.ok) return auth.response;

  const { data, error } = await auth.supabase
    .from("websites")
    .select("*")
    .order("name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ websites: data ?? [] });
}
