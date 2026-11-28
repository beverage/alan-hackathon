// Profile and sharing (spec 3, checks 6 and 8): every number computed from the tables, none from a fixture.
// Server data only, no private store. Owner: Alex's lane (cards/game.md).
import { now } from "@base/core";
import type { Sql } from "@base/db";
import type { Member, Profile, UpdateSharing } from "@base/shared";

type MemberRow = { id: string; name: string; role: Member["role"]; sharing: boolean; nudge_friends: boolean; incognito: boolean; code: string };
const toMember = (r: MemberRow): Member => ({
  id: r.id, name: r.name, role: r.role, sharing: r.sharing, nudgeFriends: r.nudge_friends, incognito: r.incognito,
});

async function memberRow(sql: Sql, id: string): Promise<MemberRow | undefined> {
  const [row] = await sql<MemberRow[]>`select m.id, u.name, m.role, m.sharing, m.nudge_friends, m.incognito, m.code
    from member m join app_user u on u.id = m.id where m.id = ${id}`;
  return row;
}

/** Null when there is no such member. A friend with sharing off or in incognito is left out: friends see no status of
 *  theirs (check 8). Sessions this month count her check-ins in the month of now(). */
export async function profile(sql: Sql, id: string): Promise<Profile | null> {
  const row = await memberRow(sql, id);
  if (!row) return null;
  const month = now().slice(0, 7);
  const [totals] = await sql<{ berries: number; sessions: number; best: number }[]>`select
    (select coalesce(sum(amount), 0)::int from ledger_entry where member_id = ${id}) as berries,
    (select count(*)::int from check_in where member_id = ${id} and at like ${month + "-%"}) as sessions,
    (select coalesce(max(weeks), 0)::int from pair_streak where ${id} in (a, b)) as best`;
  const friends = await sql<Profile["friends"]>`
    select f.id, u.name, coalesce(ps.weeks, 0)::int as "streakWeeks", coalesce(ps.multiplier, 1)::float8 as multiplier,
      coalesce(ps.paused, false) as paused,
      (select count(*)::int from check_in mine join check_in theirs on theirs.session_id = mine.session_id
        where mine.member_id = ${id} and theirs.member_id = f.id) as "sessionsTogether"
    from (select case when a = ${id} then b else a end as id from friendship where ${id} in (a, b)) f
    join member m on m.id = f.id join app_user u on u.id = f.id
    left join pair_streak ps on ps.a = least(${id}, f.id) and ps.b = greatest(${id}, f.id)
    where m.sharing and not m.incognito
    order by u.name`;
  return { member: toMember(row), berries: totals!.berries, sessionsThisMonth: totals!.sessions, bestStreak: totals!.best, code: row.code, friends: [...friends] };
}

/** Changes only the switches she sent. Null when there is no such member. */
export async function setSharing(sql: Sql, id: string, input: UpdateSharing): Promise<Member | null> {
  const [before] = await sql<{ incognito: boolean }[]>`select incognito from member where id = ${id}`;
  await sql`update member set
    sharing = coalesce(${input.sharing ?? null}::boolean, sharing),
    nudge_friends = coalesce(${input.nudgeFriends ?? null}::boolean, nudge_friends),
    incognito = coalesce(${input.incognito ?? null}::boolean, incognito)
    where id = ${id}`;
  // When the switch changed (changes only), so moments() can tell which cards came while it was on (section 3).
  if (before && input.incognito !== undefined && input.incognito !== before.incognito)
    await sql`insert into incognito_switch (member_id, at, incognito) values (${id}, ${now()}, ${input.incognito})`;
  const row = await memberRow(sql, id);
  return row ? toMember(row) : null;
}
