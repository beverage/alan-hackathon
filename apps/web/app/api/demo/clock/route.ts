// The demo clock. GET reads now(), POST moves it (null goes back to DEMO_NOW, then the wall clock) and keeps it in
// Postgres so a restart keeps it. Without a database it lives in memory only. — owner: game (companion.md, section 8)
// The companion's writes for a step from A to B go here (companion.md, section 8, "How a step works"): today the
// standing bookings, dueStanding(A, B), and the companion's wording of each moment that came, wordDue(A, B); the
// moments themselves once their triggers are plain code. It reaches the private store to write,
// but the route answers with the clock only.
import { now, setNow } from "@base/core";
import { db, isConfigured } from "@base/db";
import { DemoClock, SetDemoClock } from "@base/shared";
import { body, ok } from "@/server/http.ts";
import { saveClock } from "@/server/clock.ts";
import { provider } from "@/server/model.ts";
import { wordingStore } from "@/server/move-together-private.ts";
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
  const from = now();
  // The companion's words for the moments that come in this step (ai lane), before the clock moves: a poll then never
  // shows a card's fixed text and, seconds later, the model's. A wording failure keeps the fixed text, never the step.
  const word = (to: string) => wordDue(db(), provider(), wordingStore, from, to).catch(() => 0);
  if (input.now !== null) await word(input.now);
  await saveClock(db(), input.now);
  if (input.now === null) await word(now()); // back to DEMO_NOW or the wall clock: known only once it is set
  await dueStanding(db(), from, now());
  await saveStreaks(db()); // the week may have turned
  return ok(DemoClock, { now: now() });
}
