// Her reason for a paused week, or "No reason" (spec 4, check 8) — owner: game. Kept in the private store, so only
// her own routes reach it; friends, clubs and the club screen never see a reason.
import { now, today } from "@base/core";
import { db } from "@base/db";
import { Day, PauseReasonSet, SetPauseReason, WeekPause } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { weekOf } from "@/server/move-together-game.ts";
import { readWeekPause, setPauseReason } from "@/server/move-together-private.ts";

export const dynamic = "force-dynamic";

/** The week holding ?week= (default today): paused or not, and her reason. So Profile shows it after a reload. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const day = Day.safeParse(new URL(req.url).searchParams.get("week") ?? today());
  if (!day.success) return fail(400, "week must be YYYY-MM-DD");
  const { monday } = weekOf(day.data);
  return ok(WeekPause, { memberId: id, week: monday, ...(await readWeekPause(db(), id, monday)) });
}

/** 200 with what is kept; 404 when she hasn't paused that week. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, SetPauseReason);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  const { monday } = weekOf(input.week);
  if (!(await setPauseReason(db(), id, monday, input.reason, now()))) return fail(404, `no paused week ${monday} for ${id}`);
  return ok(PauseReasonSet, { memberId: id, week: monday, reason: input.reason });
}
