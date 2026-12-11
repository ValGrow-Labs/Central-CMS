// Liveness check for the hosting platform (Coolify health check): the app process is up.
// It deliberately does not touch the database; /api/public/health reports database status.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ status: "ok" }, { headers: { "cache-control": "no-store" } });
}
