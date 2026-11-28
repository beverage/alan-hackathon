// One session for her at any point of its life (the phone's details page): before she books, once booked, after the
// check-in. `blocked` follows rules 1 and 2 of her list (move-together-sessions.ts), so the page never offers what the
// list leaves out. It reads her care level from the private store, so only her own routes may import it. Owner: screens.
import type { Sql } from "@base/db";
import type { SessionDetail } from "@base/shared";
import { confirmation } from "./move-together-bookings.ts";
import { latestCare } from "./move-together-private.ts";
import { say } from "./move-together-words.ts";

type Row = {
  id: string; pattern_id: string | null; club_id: string | null; activity: string; name: string; area: string; date: string;
  start: string; duration_min: number; price_eur: string; spots_left: number; created_by: string | null;
  label: string; intensity: string; suitable: boolean; types: { activityId: string; reason?: string }[] | null;
  booked: boolean; checked_in_at: string | null; earned: number | null;
};

/** See SessionDetail. Null when she or the session doesn't exist. */
export async function sessionDetail(sql: Sql, memberId: string, sessionId: string, now: string): Promise<SessionDetail | null> {
  const facts = await confirmation(sql, memberId, sessionId);
  if (!facts) return null;
  const [r] = await sql<Row[]>`
    select si.id, si.pattern_id, si.club_id, si.activity, si.name, si.area, si.date, si.start, si.duration_min, si.price_eur,
      si.spots_left - (select count(*) from booking x where x.session_id = si.id)::int as spots_left, si.created_by,
      t.label, t.intensity, t.back_pain_status = 'suitable' as suitable, p.activity_types as types,
      exists (select 1 from booking b where b.member_id = ${memberId} and b.session_id = si.id) as booked,
      (select c.at from check_in c where c.member_id = ${memberId} and c.session_id = si.id and c.at <= ${now}) as checked_in_at,
      (select sum(l.amount)::int from ledger_entry l where l.member_id = ${memberId} and l.session_id = si.id and l.at <= ${now}) as earned
    from session_instance si join activity_type t on t.id = si.activity
    left join plan p on p.member_id = ${memberId} and p.status = 'approved'
    where si.id = ${sessionId}`;
  if (!r) return null;
  // The friends she checked in with: both check-ins shared, and the friend still shares (as the feed's "together").
  const together = await sql<{ name: string }[]>`
    select u.name from check_in mine join check_in c on c.session_id = mine.session_id and c.member_id <> mine.member_id
    join member fm on fm.id = c.member_id join app_user u on u.id = fm.id
    where mine.member_id = ${memberId} and mine.session_id = ${sessionId} and mine.shared and c.shared
      and greatest(mine.at, c.at) <= ${now} and fm.sharing and not fm.incognito
      and exists (select 1 from friendship f where ${memberId} in (f.a, f.b) and c.member_id in (f.a, f.b))
    order by u.name`;
  const inPlan = r.types ? r.types.some((a) => a.activityId === r.activity) : r.suitable;
  const care = await latestCare(sql, memberId, now);
  const blocked = r.booked ? null
    : `${r.date}T${r.start}:00` <= now ? say("sessionStarted")
    : care === "see_doctor" ? say("refused_see_doctor")
    : !inPlan ? say("refused_outside_plan", { activity: r.label })
    : care === "ease_off" && r.intensity !== "low" ? say("refused_not_gentler")
    : null;
  return {
    ...facts, now, activity: r.label, blocked, booked: r.booked, checkedInAt: r.checked_in_at, earned: r.earned,
    privateReason: r.types?.find((a) => a.activityId === r.activity)?.reason ?? null,
    together: together.map((f) => f.name),
    session: {
      id: r.id, patternId: r.pattern_id, clubId: r.club_id, activity: r.activity, name: r.name, area: r.area, date: r.date,
      start: r.start, durationMin: r.duration_min, priceEur: Number(r.price_eur), spotsLeft: r.spots_left, createdBy: r.created_by,
    },
  };
}
