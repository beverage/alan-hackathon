// "Not this week" on an invitation card (spec 3, check 4) — owner: game. Nobody is told.
import { db } from "@base/db";
import { Invitation } from "@base/shared";
import { fail, ok } from "@/server/http.ts";
import { declineInvitation } from "@/server/move-together-invitations.ts";

export const dynamic = "force-dynamic";

export async function POST(_req: Request, ctx: { params: Promise<{ id: string; invitationId: string }> }) {
  const { id, invitationId } = await ctx.params;
  const card = await declineInvitation(db(), id, invitationId);
  return card ? ok(Invitation, card) : fail(404, `no invitation "${invitationId}" for ${id}`);
}
