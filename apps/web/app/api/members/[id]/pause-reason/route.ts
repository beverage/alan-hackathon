// Her reason for a paused week, or "No reason" (spec 4, check 8) — owner: game. Kept in the private store, so only
// her own routes reach it; friends, clubs and the club screen never see a reason.
import { now } from "@base/core";
import { db } from "@base/db";
import { PauseReasonSet, SetPauseReason } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { weekOf } from "@/server/move-together-game.ts";
import { setPauseReason } from "@/server/move-together-private.ts";

export const dynamic = "force-dynamic";

/** 200 with what is kept; 404 when she hasn't paused that week. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, SetPauseReason);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  const { monday } = weekOf(input.week);
  if (!(await setPauseReason(db(), id, monday, input.reason, now()))) return fail(404, `no paused week ${monday} for ${id}`);
  return ok(PauseReasonSet, { memberId: id, week: monday, reason: input.reason });
}
