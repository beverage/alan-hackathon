// "What I did for you": her private log up to now(), newest first — owner: Alex's lane (companion.md, section 12).
// Lines come from act(). shortcut: the say route's refusals and the gentler swap don't write here yet.
import { now } from "@base/core";
import { db } from "@base/db";
import { ActionLog } from "@base/shared";
import { ok } from "@/server/http.ts";
import { listActions } from "@/server/move-together-private.ts";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  const items = (await listActions(db(), id, t)).map(({ params: _, ...line }) => line);
  return ok(ActionLog, { memberId: id, now: t, items });
}
