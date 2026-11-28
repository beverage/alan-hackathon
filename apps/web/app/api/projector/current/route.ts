// The club screen's data at now() (spec 6) — owner: screens. Names, the session, streaks and Berries: nothing else.
// Logic in src/server/move-together-projector.ts. Without a database, fixtures/projector.json stands in.
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { ProjectorCurrent } from "@base/shared";
import { fixture, ok } from "@/server/http.ts";
import { projectorAt } from "@/server/move-together-projector.ts";
import data from "@packs/move-together/fixtures/projector.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isConfigured()) return fixture(ProjectorCurrent, data);
  return ok(ProjectorCurrent, await projectorAt(db(), now()));
}
