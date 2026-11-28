// The demo clock. GET reads now(), POST moves it (null goes back to DEMO_NOW, then the wall clock) and keeps it in
// Postgres so a restart keeps it. Without a database it lives in memory only. — owner: game (companion.md, section 8)
// A forward step creates standing bookings and due companion cards. The response contains only the clock.
import { now, setNow, withClock } from "@base/core";
import { db, isConfigured } from "@base/db";
import { DemoClock, SetDemoClock } from "@base/shared";
import { body, ok } from "@/server/http.ts";
import { serializeClockChange, saveClock } from "@/server/clock.ts";
import { provider } from "@/server/model.ts";
import { wordingStore } from "@/server/move-together-private.ts";
import { dueEvents } from "@/server/move-together-triggers.ts";
import { dueStanding } from "@/server/move-together-standing.ts";
import { saveStreaks } from "@/server/move-together-streaks.ts";
import { wordDue } from "@/server/move-together-wording.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(DemoClock, { now: now() });
}

export async function POST(req: Request) {
  const input = await body(req, SetDemoClock);
  if (input instanceof Response) return input;
  if (!isConfigured()) {
    setNow(input.now);
    return ok(DemoClock, { now: now() });
  }
  return serializeClockChange(async () => {
    const from = now();
    await withClock(input.now, async () => {
      const to = now();
      await dueStanding(db(), from, to);
      await dueEvents(db(), from, to);
      await wordDue(db(), provider(), wordingStore, from, to).catch(() => 0);
      await saveStreaks(db());
      await saveClock(db(), input.now);
    });
    return ok(DemoClock, { now: now() });
  });
}
