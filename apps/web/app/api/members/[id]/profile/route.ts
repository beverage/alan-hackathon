// STUB: returns fixtures/profile.json — owner: game (spec 3)
import { Profile } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/profile.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, _ctx: { params: Promise<{ id: string }> }) {
  return fixture(Profile, data);
}
