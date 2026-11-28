// STUB: returns fixtures/clinician.json — owner: game (thryve-plan.md, T5; spec 1's review state: ai). Nice to have.
// Shows only a summary the member chose to send. Never import the private store here: a test checks it.
import { ClinicianView } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/clinician.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, _ctx: { params: Promise<{ id: string }> }) {
  return fixture(ClinicianView, data);
}
