// A member pauses a week (spec 4) — owner: game. Logic in src/server/move-together-pauses.ts.
import { db } from "@base/db";
import { CreatePause, Pause } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { pauseWeek } from "@/server/move-together-pauses.ts";

export const dynamic = "force-dynamic";

/** 201 for a new pause, 200 when that week was already paused, 404 or 409 otherwise. */
export async function POST(req: Request) {
  const input = await body(req, CreatePause);
  if (input instanceof Response) return input;
  const r = await pauseWeek(db(), input);
  return "error" in r ? fail(r.status, r.error) : ok(Pause, r.pause, { status: r.created ? 201 : 200 });
}
