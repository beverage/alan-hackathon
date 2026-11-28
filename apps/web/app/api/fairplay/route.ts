// STUB: returns fixtures/fairplay.json — owner: game (thryve-plan.md, T4). The real one reads fairplay_stat.
import { FairPlay } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/fairplay.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET() {
  return fixture(FairPlay, data);
}
