// Home — owner: game. Real: the invitation card (spec 3, checks 3, 4 and 8). The companion's card is its own route, /moment.
// shortcut: everything but `invitations` and `now` is still fixtures/home-sophie.json (home-marc.json for marc).
// Without a database the whole fixture is returned.
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { MemberHome } from "@base/shared";
import { fixture } from "@/server/http.ts";
import { openInvitations } from "@/server/move-together-invitations.ts";
import sophie from "@packs/move-together/fixtures/home-sophie.json" with { type: "json" };
import marc from "@packs/move-together/fixtures/home-marc.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const data = id === "marc" ? marc : sophie;
  if (!isConfigured()) return fixture(MemberHome, data);
  return fixture(MemberHome, { ...data, now: now(), invitations: await openInvitations(db(), id) });
}
