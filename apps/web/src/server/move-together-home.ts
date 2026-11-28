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
  const { monday, sunday } = weekOf(at.slice(0, 10));
  const [plan] = await sql<{ status: NonNullable<MemberHome["plan"]>["status"]; weekly_dose: number }[]>`
    select status, weekly_dose from plan where member_id = ${id} order by approved_at desc nulls last, id limit 1`;
  if (!plan) return null;
  const completed = await sql<{ date: string; activity: string; total: number }[]>`
    select left(c.at, 10) as date, a.label as activity, (count(*) over ())::int as total
    from check_in c join session_instance s on s.id = c.session_id join activity_type a on a.id = s.activity
    where c.member_id = ${id} and c.at >= ${monday} and c.at <= ${at}
    order by c.at, c.id limit ${plan.weekly_dose}`;
  const progress = { status: plan.status, weeklyDose: plan.weekly_dose, doneThisWeek: completed[0]?.total ?? 0, personalised: plan.status === "approved" };
  if (!progress.personalised) return progress;
  const [nextBooking] = await sql<{ date: string; activity: string; start: string }[]>`
    select s.date, a.label as activity, s.start
    from booking b join session_instance s on s.id = b.session_id join activity_type a on a.id = s.activity
    where b.member_id = ${id} and b.source = 'app' and b.created_at <= ${at}
      and s.date between ${monday} and ${sunday} and (s.date || 'T' || s.start || ':00') > ${at}
      and not exists (select 1 from check_in c where c.member_id = b.member_id and c.session_id = b.session_id and c.at <= ${at})
    order by s.date, s.start, s.id limit 1`;
  return { ...progress, completedSessions: completed.map(({ date, activity }) => ({ date, activity })), nextBooking: nextBooking ?? null };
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
