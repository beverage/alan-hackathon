// STUB: returns fixtures/projector.json — owner: screens (spec 6). Names, session, streaks, Berries: nothing else.
import { ProjectorCurrent } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/projector.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET() {
  return fixture(ProjectorCurrent, data);
}
