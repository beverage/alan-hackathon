// One session for her, at any point of its life: before she books, once booked, after the check-in (the phone's
// details page). Her own route: it reads her care level from the private store. Real only, no fixture. Owner: screens.
import { now } from "@base/core";
import { db } from "@base/db";
import { SessionDetail } from "@base/shared";
import { fail, ok } from "@/server/http.ts";
import { sessionDetail } from "@/server/move-together-session-detail.ts";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; sessionId: string }> }) {
  const { id, sessionId } = await ctx.params;
  const d = await sessionDetail(db(), id, sessionId, now());
  return d ? ok(SessionDetail, d) : fail(404, `no session ${sessionId} for ${id}`);
}
