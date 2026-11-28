// "What I may do for you" — owner: Alex's lane (companion.md, section 12). Reads and writes her mandate in the private
// store; without a database, fixtures/mandate.json. canSet() refuses auto for spend_berries, share_with_clinician and
// anything that starts at ask and may not be raised, and any change to contact_doctor (check 2).
import { db, isConfigured } from "@base/db";
import { Mandate, UpdateMandate } from "@base/shared";
import { body, fail, fixture, ok } from "@/server/http.ts";
import { canSet } from "@/server/move-together-delegate.ts";
import { readMandate, writeMandate } from "@/server/move-together-private.ts";
import data from "@packs/move-together/fixtures/mandate.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isConfigured()) return fixture(Mandate, { ...data, memberId: id });
  return ok(Mandate, await readMandate(db(), id));
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, UpdateMandate);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  if (!canSet(input.action, input.level)) return fail(403, `${input.action} can't be set to ${input.level}`);
  if (input.standing && !(input.action === "book" && input.level === "auto")) return fail(400, "a standing booking is book at auto");
  if (!isConfigured()) {
    const standing = input.standing ? { ...input.standing, label: `Every week: ${input.standing.patternId}` } : null;
    const entries = data.entries.map((e) => (e.action === input.action ? { ...e, level: input.level, standing } : e));
    return fixture(Mandate, { memberId: id, entries });
  }
  const m = await writeMandate(db(), id, input);
  if (m === "no_member") return fail(404, `no member ${id}`);
  if (m === "bad_standing") return fail(400, "no such session pattern, or not her friend");
  return ok(Mandate, m);
}
