// Edits or deletes one line of what the companion remembers, and returns the list (companion.md, section 13).
// A deleted line is gone for the companion too: her rows for it are deleted, and older check-ins don't bring it back.
// Editing puts her words in place of the fixed sentence; the weight doesn't move. Owner: ai.
import { now } from "@base/core";
import { db } from "@base/db";
import { MemoryList, UpdateMemoryLine } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import { editLine, forget, recall } from "@/server/move-together-private.ts";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; lineId: string }> };

const list = async (id: string) => fixture(MemoryList, { memberId: id, lines: (await recall(db(), id, now())).lines });

export async function PATCH(req: Request, ctx: Ctx) {
  const input = await body(req, UpdateMemoryLine);
  if (input instanceof Response) return input;
  const { id, lineId } = await ctx.params;
  if (!(await editLine(db(), id, lineId, input.text, now()))) return fail(404, `no memory line ${lineId}`);
  return list(id);
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id, lineId } = await ctx.params;
  if (!(await forget(db(), id, lineId, now()))) return fail(404, `no memory line ${lineId}`);
  return list(id);
}
