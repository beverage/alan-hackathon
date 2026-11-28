// STUB: returns fixtures/sharing.json with the new settings — owner: game (spec 3; incognito: companion.md, section 3)
import { Member, UpdateSharing } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/sharing.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, UpdateSharing);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  return fixture(Member, { ...data, id, ...input });
}
