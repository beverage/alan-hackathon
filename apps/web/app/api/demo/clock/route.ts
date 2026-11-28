// The demo clock. Not a stub: GET reads now(), POST moves it (null goes back to DEMO_NOW, then the wall clock).
// Per server process, so one container only. — owner: data (spec 7)
import { now, setNow } from "@base/core";
import { DemoClock, SetDemoClock } from "@base/shared";
import { body, ok } from "@/server/http.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  return ok(DemoClock, { now: now() });
}

export async function POST(req: Request) {
  const input = await body(req, SetDemoClock);
  if (input instanceof Response) return input;
  setNow(input.now);
  return ok(DemoClock, { now: now() });
}
