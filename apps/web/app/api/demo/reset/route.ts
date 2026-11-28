// STUB: returns fixtures/demo-clock.json — owner: data (spec 6, check 5).
// The real one deletes only rows with source 'app' and puts the clock back. It must never wipe the history.
import { DemoClock } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/demo-clock.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST() {
  return fixture(DemoClock, data);
}
