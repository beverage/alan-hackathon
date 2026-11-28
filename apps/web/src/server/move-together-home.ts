// Home (spec 3, companion.md): her plan this week, Berries, friends' streaks and invitations, all from the tables.
// Berries and friends come from profile(), so Home and Profile always say the same. Server data only, no private store.
// Owner: game.
import { now } from "@base/core";
import type { Sql } from "@base/db";
import type { MemberHome } from "@base/shared";
import { weekOf } from "./move-together-game.ts";
import { openInvitations } from "./move-together-invitations.ts";
import { profile } from "./move-together-profile.ts";

export async function weeklyProgress(sql: Sql, id: string, at: string): Promise<MemberHome["plan"]> {
  const { monday } = weekOf(at.slice(0, 10));
  const [plan] = await sql<{ status: NonNullable<MemberHome["plan"]>["status"]; weekly_dose: number }[]>`
    select status, weekly_dose from plan where member_id = ${id} order by approved_at desc nulls last, id limit 1`;
  const [done] = await sql<{ n: number }[]>`
    select count(*)::int as n from check_in where member_id = ${id} and at >= ${monday} and at <= ${at}`;
  return plan ? { status: plan.status, weeklyDose: plan.weekly_dose, doneThisWeek: done!.n, personalised: plan.status === "approved" } : null;
}

/** Null when there is no such member. "Done this week" counts her check-ins from Monday up to now(). A plan that isn't
 *  approved yet is shown as not personalised (spec 1: nothing personalised reaches her before approval). */
export async function home(sql: Sql, id: string): Promise<MemberHome | null> {
  const p = await profile(sql, id);
  if (!p) return null;
  const at = now();
  return {
    member: p.member,
    now: at,
    plan: await weeklyProgress(sql, id, at),
    berries: p.berries,
    invitations: await openInvitations(sql, id),
    friends: p.friends.map(({ sessionsTogether: _, ...f }) => f),
  };
}
