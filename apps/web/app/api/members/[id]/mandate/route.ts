// "What I may do for you" (companion.md, section 12), from her mandate in the private store. canSet() refuses auto for
// spend_berries, share_with_clinician and anything that starts at ask and may not be raised, and any change to
// contact_doctor (check 2), before anything is written. — owner: Alex's lane
import { db } from "@base/db";
import { Mandate, UpdateMandate } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import { canSet } from "@/server/move-together-delegate.ts";
import { readMandate, setMandate } from "@/server/move-together-private.ts";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  return fixture(Mandate, { memberId: id, entries: await readMandate(db(), id) });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, UpdateMandate);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  if (!canSet(input.action, input.level)) return fail(403, `${input.action} can't be set to ${input.level}`);
  if (input.standing && !(input.action === "book" && input.level === "auto")) return fail(400, "a standing booking is book at auto");
  const sql = db();
  if (input.standing) {
    const [known] = await sql`select 1 from session_pattern where id = ${input.standing.patternId}`;
    if (!known) return fail(404, `no session pattern ${input.standing.patternId}`);
  }
  await setMandate(sql, id, input.action, input.level, input.standing ?? null);
  return fixture(Mandate, { memberId: id, entries: await readMandate(sql, id) });
}
