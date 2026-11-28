// STUB: "What I may do for you" from fixtures/mandate.json — owner: Alex's lane. The rule is already real: canSet()
// refuses auto for spend_berries, share_with_clinician and anything that starts at ask and may not be raised, and
// any change to contact_doctor (check 2). The real route reads and writes her mandate in the private store.
import { Mandate, UpdateMandate } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import { canSet } from "@/server/move-together-delegate.ts";
import data from "@packs/move-together/fixtures/mandate.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return fixture(Mandate, { ...data, memberId: id });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, UpdateMandate);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  if (!canSet(input.action, input.level)) return fail(403, `${input.action} can't be set to ${input.level}`);
  if (input.standing && !(input.action === "book" && input.level === "auto")) return fail(400, "a standing booking is book at auto");
  const standing = input.standing ? { ...input.standing, label: `Every week: ${input.standing.patternId}` } : null;
  const entries = data.entries.map((e) => (e.action === input.action ? { ...e, level: input.level, standing } : e));
  return fixture(Mandate, { memberId: id, entries });
}
