// The demo reset: deletes what the app wrote and puts the clock back. It never wipes the seeded history.
// Without a database it only puts the clock back. — owner: game (companion.md, section 8)
import { now, setNow } from "@base/core";
import { db, isConfigured } from "@base/db";
import { DemoClock } from "@base/shared";
import { ok } from "@/server/http.ts";
import { serializeClockChange } from "@/server/clock.ts";
import { resetDemo } from "@/server/demo-reset.ts";

export const dynamic = "force-dynamic";

export async function POST() {
  if (isConfigured()) await serializeClockChange(() => resetDemo(db()));
  else setNow(null);
  return ok(DemoClock, { now: now() });
}
