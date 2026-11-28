// What the companion remembers about her at now() (companion.md, section 13): the weights her answers, undos and
// check-ins moved, and her words as she gave them. Owner: ai. Reads the private store, so it stays under her own id.
import { now } from "@base/core";
import { db } from "@base/db";
import { MemoryList } from "@base/shared";
import { fixture } from "@/server/http.ts";
import { recall } from "@/server/move-together-private.ts";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { lines } = await recall(db(), id, now());
  return fixture(MemoryList, { memberId: id, lines });
}
