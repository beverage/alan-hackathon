// STUB: returns fixtures/signals.json — owner: data (thryve-plan.md, T3; slow_week only). The real one reads
// the private store and returns her open signals known at now().
import { MemberSignals } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/signals.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, _ctx: { params: Promise<{ id: string }> }) {
  return fixture(MemberSignals, data);
}
