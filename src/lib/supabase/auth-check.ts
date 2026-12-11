import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Verifies that an authenticated user has an active Super Admin profile.
 */
export async function isAuthorizedSuperAdmin(
  supabase: SupabaseClient,
  userId: string
): Promise<boolean> {
  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("role, is_active")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile?.is_active) {
    return false;
  }

  return profile.role === "super_admin";
}
