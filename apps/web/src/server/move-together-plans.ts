import { now } from "@base/core";
import type { Sql } from "@base/db";
import { Plan, type UpdatePlan } from "@base/shared";

type Result = { plan: Plan } | { status: number; error: string };

const columns = `id, member_id as "memberId", status, limits, weekly_dose as "weeklyDose",
  activity_types as "activityTypes", rest_days as "restDays", approved_by as "approvedBy", approved_at as "approvedAt"`;

export async function planForMember(sql: Sql, memberId: string): Promise<Plan | null> {
  const [row] = await sql`select ${sql.unsafe(columns)} from plan where member_id = ${memberId}
    order by (status <> 'approved') desc, id limit 1`;
  return row ? Plan.parse(row) : null;
}

export async function editPlan(sql: Sql, id: string, changes: UpdatePlan): Promise<Result> {
  return sql.begin(async (tx) => {
    const [row] = await tx`select ${tx.unsafe(columns)} from plan where id = ${id} for update`;
    if (!row) return { status: 404, error: "Unknown plan" };
    const plan = Plan.parse(row);
    if (plan.status === "approved") return { status: 409, error: "This plan has already been approved" };
    const activities = changes.activityIds
      ? plan.activityTypes.filter((a) => changes.activityIds!.includes(a.activityId))
      : plan.activityTypes;
    if (changes.activityIds && activities.length !== changes.activityIds.length) {
      return { status: 400, error: "Choose activities already listed in this draft" };
    }
    const [saved] = await tx`update plan set weekly_dose = ${changes.weeklyDose ?? plan.weeklyDose},
      limits = ${tx.json(changes.limits ?? plan.limits)}, activity_types = ${tx.json(activities)}
      where id = ${id} returning ${tx.unsafe(columns)}`;
    return { plan: Plan.parse(saved) };
  });
}

export async function approvePlan(sql: Sql, id: string, clinicianId: string): Promise<Result> {
  const [clinician] = await sql`select id from member where id = ${clinicianId} and role = 'clinician'`;
  if (!clinician) return { status: 403, error: "A clinician is required to approve a plan" };
  const [row] = await sql`update plan set status = 'approved',
    approved_at = case when status = 'approved' then approved_at else ${now()} end,
    approved_by = case when status = 'approved' then approved_by else ${clinicianId} end
    where id = ${id} returning ${sql.unsafe(columns)}`;
  return row ? { plan: Plan.parse(row) } : { status: 404, error: "Unknown plan" };
}
