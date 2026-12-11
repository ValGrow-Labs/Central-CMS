// Daily cleanup (Coolify scheduled task, 03:00): deletes expired published articles, unpublished AI
// drafts older than 5 days and seen-story records older than 14 days. Logic lives in the database
// function cleanup_expired_content (supabase/migrations/20261211000004_automation.sql).
import { createServiceClient } from "./lib/db.ts";

async function main(): Promise<void> {
  const db = createServiceClient();
  const { data, error } = await db.rpc("cleanup_expired_content");
  if (error) throw new Error(`Cleanup failed: ${error.message}`);
  console.log(`Cleanup: ${JSON.stringify(data)}`);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
