// STUB: edits or deletes one line of fixtures/memory.json and returns the list — owner: ai (companion.md, section 4).
// The real one changes the private store, so a deleted line is gone for the companion too.
import { MemoryList, UpdateMemoryLine } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/memory.json" with { type: "json" };

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string; lineId: string }> };

export async function PATCH(req: Request, ctx: Ctx) {
  const input = await body(req, UpdateMemoryLine);
  if (input instanceof Response) return input;
  const { id, lineId } = await ctx.params;
  if (!data.lines.some((l) => l.id === lineId)) return fail(404, `no memory line ${lineId}`);
  return fixture(MemoryList, { memberId: id, lines: data.lines.map((l) => (l.id === lineId ? { ...l, text: input.text } : l)) });
}

export async function DELETE(_req: Request, ctx: Ctx) {
  const { id, lineId } = await ctx.params;
  if (!data.lines.some((l) => l.id === lineId)) return fail(404, `no memory line ${lineId}`);
  return fixture(MemoryList, { memberId: id, lines: data.lines.filter((l) => l.id !== lineId) });
}
