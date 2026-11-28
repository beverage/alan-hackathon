// STUB: undoes one line of fixtures/actions.json and returns the log — owner: Alex's lane. The window is already real:
// nothing undoes after undoUntil, and a message already sent never undoes. The real route restores the state before
// the action through the same functions the manual routes use (check 4), and marks the row undone in the private log.
import { now } from "@base/core";
import { ActionLog } from "@base/shared";
import { fail, fixture } from "@/server/http.ts";
import { say } from "@/server/move-together-words.ts";
import data from "@packs/move-together/fixtures/actions.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string; actionId: string }> }) {
  const { id, actionId } = await ctx.params;
  const t = now();
  const item = data.items.find((i) => i.id === actionId && i.at <= t);
  if (!item) return fail(404, `no action ${actionId}`);
  if (item.outcome !== "done" || !item.undoUntil || t > item.undoUntil) return fail(409, "this can't be undone any more");
  const items = data.items
    .filter((i) => i.at <= t)
    .map((i) => (i.id === actionId ? { ...i, outcome: "undone", text: say("logUndone", { line: i.text }), undoUntil: null } : i))
    .reverse();
  return fixture(ActionLog, { memberId: id, now: t, items });
}
