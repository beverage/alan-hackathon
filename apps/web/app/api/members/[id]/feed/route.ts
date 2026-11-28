// The feed — owner: game (companion.md, section 7). Built from the tables, only what this member may see, newest first.
// Without a database, fixtures/feed.json up to now().
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { Feed } from "@base/shared";
import { fail, fixture, ok } from "@/server/http.ts";
import { feed } from "@/server/move-together-feed.ts";
import data from "@packs/move-together/fixtures/feed.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  if (!isConfigured()) return fixture(Feed, { memberId: id, now: t, items: data.items.filter((i) => i.at <= t).reverse() });
  const f = await feed(db(), id, t);
  return f ? ok(Feed, f) : fail(404, `no member ${id}`);
}
