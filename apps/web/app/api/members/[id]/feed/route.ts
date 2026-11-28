// STUB: returns fixtures/feed.json up to now(), newest first — owner: game (companion.md, section 7).
// The real one builds it from bookings, check-ins, streaks, pauses and the ledger, and returns only what this member
// may see. Her own companion lines come from the private store; a friend's items never carry a reason.
import { now } from "@base/core";
import { Feed } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/feed.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  return fixture(Feed, { memberId: id, now: t, items: data.items.filter((i) => i.at <= t).reverse() });
}
