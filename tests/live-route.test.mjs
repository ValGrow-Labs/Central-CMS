import test from "node:test";
import assert from "node:assert/strict";
import { GET, dynamic } from "../src/app/api/public/live/route.ts";

test("live route answers ok without touching the database", async () => {
  assert.equal(dynamic, "force-dynamic");
  const res = await GET();
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: "ok" });
  assert.equal(res.headers.get("cache-control"), "no-store");
});
