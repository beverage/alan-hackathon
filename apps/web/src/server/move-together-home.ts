// Home (spec 3, companion.md): her plan this week, Berries, friends' streaks and invitations, all from the tables.
// Berries and friends come from profile(), so Home and Profile always say the same. Server data only, no private store.
// Owner: game.
import { now } from "@base/core";
import type { QuerySql, Sql } from "@base/db";
import type { MemberHome } from "@base/shared";
import { weekOf } from "./move-together-game.ts";
import { weeklyProgress } from "./weekly-progress.ts";
import { openInvitations } from "./move-together-invitations.ts";
import { profile } from "./move-together-profile.ts";

async function homePlan(sql: QuerySql, id: string, at: string): Promise<MemberHome["plan"]> {
  const progress = await weeklyProgress(sql, id, at);
  if (!progress?.personalised) return progress;
  const { monday, sunday } = weekOf(at.slice(0, 10));
  const completed = await sql<{ date: string; activity: string }[]>`
    select left(c.at, 10) as date, a.label as activity
    from check_in c join session_instance s on s.id = c.session_id join activity_type a on a.id = s.activity
    where c.member_id = ${id} and c.at >= ${monday} and c.at <= ${at}
    order by c.at, c.id limit ${progress.weeklyDose}`;
  const [nextBooking] = await sql<{ date: string; activity: string; start: string }[]>`
    select s.date, a.label as activity, s.start
    from booking b join session_instance s on s.id = b.session_id join activity_type a on a.id = s.activity
    where b.member_id = ${id} and b.source = 'app' and b.created_at <= ${at}
      and s.date between ${monday} and ${sunday} and (s.date || 'T' || s.start || ':00') > ${at}
      and not exists (select 1 from check_in c where c.member_id = b.member_id and c.session_id = b.session_id and c.at <= ${at})
    order by s.date, s.start, s.id limit 1`;
  return { ...progress, completedSessions: [...completed], nextBooking: nextBooking ?? null };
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
    // Use one snapshot so a new check-in cannot land between the count and its labels.
    plan: await sql.begin("isolation level repeatable read read only", tx => homePlan(tx, id, at)),
    berries: p.berries,
    invitations: await openInvitations(sql, id),
    friends: p.friends.map(({ sessionsTogether: _, ...f }) => f),
  };
}
