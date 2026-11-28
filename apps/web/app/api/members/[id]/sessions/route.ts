// STUB: returns fixtures/sessions.json — owner: ai (spec 2, the ranker)
// The real one drops the sessions that clash with her calendar first, with clashes() from the private store, so the
// ranker never sees them (companion.md, section 13). act() already refuses to book one.
import { SessionList } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/sessions.json" with { type: "json" };

export const dynamic = "force-dynamic";

/** ?date=YYYY-MM-DD, today() when missing. */
export async function GET(_req: Request, _ctx: { params: Promise<{ id: string }> }) {
  return fixture(SessionList, data);
}
