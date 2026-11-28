// Sharing, "Friends may nudge me" and incognito — owner: game (spec 3, check 8; incognito: companion.md, section 3).
// Without a database, fixtures/sharing.json with the new settings.
import { db, isConfigured } from "@base/db";
import { Member, UpdateSharing } from "@base/shared";
import { body, fail, fixture, ok } from "@/server/http.ts";
import { setSharing } from "@/server/move-together-profile.ts";
import data from "@packs/move-together/fixtures/sharing.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, UpdateSharing);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  if (!isConfigured()) return fixture(Member, { ...data, id, ...input });
  const m = await setSharing(db(), id, input);
  return m ? ok(Member, m) : fail(404, `no member ${id}`);
}
