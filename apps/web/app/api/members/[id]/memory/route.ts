// STUB: returns fixtures/memory.json — owner: ai (companion.md, section 4). The real one reads the private store.
import { MemoryList } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/memory.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return fixture(MemoryList, { ...data, memberId: id });
}
