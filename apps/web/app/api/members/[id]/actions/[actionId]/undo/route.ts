// Undoes one line of her log through undo(): restores the state before the action, marks the line undone, and
// returns the log. Nothing undoes after undoUntil, and a message already sent never does — owner: Alex's lane.
import { db } from "@base/db";
import { fail } from "@/server/http.ts";
import { undo } from "@/server/move-together-act.ts";
import { GET } from "../../route.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string; actionId: string }> }) {
  const { id, actionId } = await ctx.params;
  const done = await undo(db(), id, actionId);
  if (done === "not_found") return fail(404, `no action ${actionId}`);
  if (done === "too_late") return fail(409, "this can't be undone any more");
  return GET(req, { params: Promise.resolve({ id }) });
}
