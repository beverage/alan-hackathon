// The club screen at now() (spec 6): the session it shows, who has checked in, and once two friends are in, "showed
// up together" with the pair's streak and the group's Berries. Plain code over the server tables (session_instance,
// booking, check_in, friendship, pair_streak, ledger_entry); never the private store, and no health word.
// Owner: screens (Kyrylo), written in Alex's lane.
// There is no sticker or club code any more (decision 2026-11-28-1435: friends scan each other's phones), so `code`
// and `link` stay null.
import type { Sql } from "@base/db";
import type { ProjectorCurrent } from "@base/shared";

type Row = { id: string; name: string; area: string; start: string; duration_min: number; here: number; booked: number };

const at = (date: string, hhmm: string, plusMin = 0) =>
  new Date(Date.parse(`${date}T${hhmm}:00Z`) + plusMin * 60_000).toISOString().slice(0, 19);

/** The session the screen shows at `t`: one open for check-in (15 minutes before its start until its end) that a
 *  member booked or checked in to, the one with the most people in first; else the next one later that day that a
 *  member booked; else none. Then who is in, and who came together. */
export async function projectorAt(sql: Sql, t: string): Promise<ProjectorCurrent> {
  const day = t.slice(0, 10);
  const today = await sql<Row[]>`
    select si.id, si.name, si.area, si.start, si.duration_min,
      (select count(*) from check_in c where c.session_id = si.id and c.at <= ${t})::int as here,
      (select count(*) from booking b where b.session_id = si.id and b.created_at <= ${t})::int as booked
    from session_instance si where si.date = ${day}`;
  const known = today.filter((s) => s.here > 0 || s.booked > 0);
  const open = known
    .filter((s) => at(day, s.start, -15) <= t && t <= at(day, s.start, s.duration_min))
    .sort((a, b) => b.here - a.here || b.booked - a.booked || a.start.localeCompare(b.start));
  const next = known.filter((s) => at(day, s.start) > t && s.booked > 0).sort((a, b) => a.start.localeCompare(b.start));
  const s = open[0] ?? next[0];
  if (!s) return { session: null, code: null, link: null, checkedIn: [], together: null };

  // Only members who share and aren't in incognito: nothing of hers shows otherwise.
  const inside = await sql<{ id: string; name: string; at: string }[]>`
    select c.member_id as id, u.name, c.at from check_in c
    join member m on m.id = c.member_id join app_user u on u.id = m.id
    where c.session_id = ${s.id} and c.at <= ${t} and c.shared and m.sharing and not m.incognito
    order by c.at, u.name`;
  const ids = inside.map((m) => m.id);
  const pairs = ids.length < 2 ? [] : await sql<{ a: string; b: string; weeks: number }[]>`
    select f.a, f.b, coalesce(p.weeks, 0)::int as weeks from friendship f
    left join pair_streak p on p.a = f.a and p.b = f.b
    where f.a in ${sql(ids)} and f.b in ${sql(ids)}`;
  let together: ProjectorCurrent["together"] = null;
  if (pairs.length) {
    const names = inside.filter((m) => pairs.some((p) => p.a === m.id || p.b === m.id));
    const [paid] = await sql<{ berries: number }[]>`
      select coalesce(sum(amount), 0)::int as berries from ledger_entry
      where session_id = ${s.id} and at <= ${t} and member_id in ${sql(names.map((m) => m.id))}`;
    // pair_streak counts the weeks they met before this one; meeting now makes this week the next.
    together = { names: names.map((m) => m.name), streakWeeks: Math.max(...pairs.map((p) => p.weeks)) + 1, berries: paid!.berries };
  }
  return {
    session: { id: s.id, name: s.name, area: s.area, start: s.start, end: at(day, s.start, s.duration_min).slice(11, 16) },
    code: null,
    link: null,
    checkedIn: inside.map((m) => ({ name: m.name, at: m.at })),
    together,
  };
}
