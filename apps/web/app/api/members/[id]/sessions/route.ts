// STUB: returns fixtures/sessions.json — owner: ai (spec 2, the ranker)
import { SessionList } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/sessions.json" with { type: "json" };

export const dynamic = "force-dynamic";

/** ?date=YYYY-MM-DD, today() when missing. */
export async function GET(_req: Request, _ctx: { params: Promise<{ id: string }> }) {
  return fixture(SessionList, data);
}
