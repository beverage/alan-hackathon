// STUB: "What I did for you" from fixtures/actions.json up to now(), newest first — owner: Alex's lane.
// The real one reads the private log.
import { now } from "@base/core";
import { ActionLog } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/actions.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  return fixture(ActionLog, { memberId: id, now: t, items: data.items.filter((i) => i.at <= t).reverse() });
}
