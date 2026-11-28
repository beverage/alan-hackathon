import { db, isConfigured } from "@base/db";
import { planForMember } from "@/server/move-together-plans.ts";
import { ClinicianView } from "@base/shared";
import { fail, fixture, ok } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/clinician.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!isConfigured()) return id === data.member.id ? fixture(ClinicianView, data) : fail(404, "No member plan");
  const sql = db();
  const plan = await planForMember(sql, id);
  if (!plan) return fail(404, "No member plan");
  const [member] = await sql<ClinicianView["member"][]>`select m.id, u.name, m.role, m.sharing,
    m.nudge_friends as "nudgeFriends", m.incognito from member m join app_user u on u.id = m.id where m.id = ${id}`;
  if (!member) return fail(404, "Unknown member");
  // Only the supplied demo member has a pre-shared, simulated clinician summary.
  const summary = id === data.member.id ? ClinicianView.parse(data) : { pauses: [], weeks: [], standsOut: [], wearDays: 0, shared: [] };
  return ok(ClinicianView, { ...summary, plan, member });
}
