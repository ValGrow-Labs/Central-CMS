import React from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isAuthorizedSuperAdmin } from "@/lib/supabase/auth-check";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    redirect("/login");
  }

  const isSuperAdmin = await isAuthorizedSuperAdmin(supabase, user.id);
  if (!isSuperAdmin) {
    redirect("/login?error=unauthorized");
  }

  return <>{children}</>;
}
