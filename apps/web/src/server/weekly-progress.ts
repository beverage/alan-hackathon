import type { QuerySql } from "@base/db";
import type { MemberHome } from "@base/shared";
import { weekOf } from "./move-together-game.ts";

export async function weeklyProgress(sql: QuerySql, id: string, at: string): Promise<MemberHome["plan"]> {
  const { monday } = weekOf(at.slice(0, 10));
  const [plan] = await sql<{ status: NonNullable<MemberHome["plan"]>["status"]; weekly_dose: number }[]>`
    select status, weekly_dose from plan where member_id = ${id} order by approved_at desc nulls last, id limit 1`;
  const [done] = await sql<{ n: number }[]>`
    select count(*)::int as n from check_in where member_id = ${id} and at >= ${monday} and at <= ${at}`;
  return plan ? { status: plan.status, weeklyDose: plan.weekly_dose, doneThisWeek: done!.n, personalised: plan.status === "approved" } : null;
}
