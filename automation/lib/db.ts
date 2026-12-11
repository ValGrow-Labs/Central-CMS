import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Supabase client with the service role key. Server-side only: it bypasses row-level security,
 * so it must never be used from browser code or exposed through NEXT_PUBLIC_* variables.
 */
export function createServiceClient(): SupabaseClient {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  }
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
