// Home — owner: game. Every number from the tables (src/server/move-together-home.ts), the same as Profile's; the
// companion's card is its own route, /moment. Without a database, fixtures/home-sophie.json (home-marc.json for marc).
import { db, isConfigured } from "@base/db";
import { MemberHome } from "@base/shared";
import { fail, fixture, ok } from "@/server/http.ts";
import { home } from "@/server/move-together-home.ts";
import sophie from "@packs/move-together/fixtures/home-sophie.json" with { type: "json" };
import marc from "@packs/move-together/fixtures/home-marc.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isConfigured()) return fixture(MemberHome, id === "marc" ? marc : sophie);
  const h = await home(db(), id);
  return h ? ok(MemberHome, h) : fail(404, `no member ${id}`);
}
