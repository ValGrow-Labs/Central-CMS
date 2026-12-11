// Reads the local Supabase stack's URL and keys from `supabase status -o env`.
// Requires `npm run db:start` to have been run.
import { execSync } from "node:child_process";

let cached = null;

export function localEnv() {
  if (cached) return cached;
  let out;
  try {
    out = execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
  } catch (err) {
    throw new Error(`Local Supabase is not running. Start it with "npm run db:start".\n${err.message}`);
  }
  const vars = {};
  for (const line of out.split(/\r?\n/)) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) vars[m[1]] = m[2];
  }
  const url = vars.API_URL;
  const anonKey = vars.ANON_KEY;
  const serviceKey = vars.SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    throw new Error(`Could not read API_URL / ANON_KEY / SERVICE_ROLE_KEY from supabase status:\n${out}`);
  }
  cached = { url, anonKey, serviceKey };
  return cached;
}
