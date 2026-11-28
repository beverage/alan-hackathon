// STUB: returns fixtures/home-sophie.json (home-marc.json for marc) — owner: game. The companion's card is its own route, /moment
import { MemberHome } from "@base/shared";
import { fixture } from "@/server/http.ts";
import sophie from "@packs/move-together/fixtures/home-sophie.json" with { type: "json" };
import marc from "@packs/move-together/fixtures/home-marc.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return fixture(MemberHome, id === "marc" ? marc : sophie);
}
