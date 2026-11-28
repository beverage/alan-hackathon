// The demo clock. GET reads now(), POST moves it (null goes back to DEMO_NOW, then the wall clock) and keeps it in
// Postgres so a restart keeps it. Without a database it lives in memory only. — owner: game (companion.md, section 8)
// The companion's writes for a step, due(A, B), go here once moments() is real.
import { now, setNow } from "@base/core";
import { db, isConfigured } from "@base/db";
import { DemoClock, SetDemoClock } from "@base/shared";
import { body, ok } from "@/server/http.ts";
import { saveClock } from "@/server/clock.ts";
import { saveStreaks } from "@/server/move-together-streaks.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(DemoClock, { now: now() });
}

export async function POST(req: Request) {
  const input = await body(req, SetDemoClock);
  if (input instanceof Response) return input;
  if (isConfigured()) {
    await saveClock(db(), input.now);
    await saveStreaks(db()); // the week may have turned
  }
  else setNow(input.now);
  return ok(DemoClock, { now: now() });
}
