// Creates (or reuses) a login and makes it an active super admin.
// Usage: npm run create-admin -- <email> <password> [full name]
import { createServiceClient } from "../automation/lib/db.ts";

async function findUserIdByEmail(
  db: ReturnType<typeof createServiceClient>,
  email: string
): Promise<string | null> {
  for (let page = 1; page < 50; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const match = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
    if (match) return match.id;
    if (data.users.length < 200) return null;
  }
  return null;
}

async function main(): Promise<void> {
  const [email, password, ...nameParts] = process.argv.slice(2);
  if (!email || !password) {
    console.error("Usage: npm run create-admin -- <email> <password> [full name]");
    process.exitCode = 1;
    return;
  }
  const fullName = nameParts.join(" ").trim() || null;
  const db = createServiceClient();

  let userId = await findUserIdByEmail(db, email);
  if (!userId) {
    const { data, error } = await db.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: fullName ? { full_name: fullName } : undefined,
    });
    if (error) throw new Error(`Could not create user: ${error.message}`);
    userId = data.user.id;
  } else {
    const { error } = await db.auth.admin.updateUserById(userId, { password, email_confirm: true });
    if (error) throw new Error(`Could not update user: ${error.message}`);
  }

  const { error: profileError } = await db
    .from("user_profiles")
    .upsert({ id: userId, full_name: fullName, role: "super_admin", is_active: true }, { onConflict: "id" });
  if (profileError) throw new Error(`Could not save profile: ${profileError.message}`);

  console.log(`Admin ready: ${email}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
