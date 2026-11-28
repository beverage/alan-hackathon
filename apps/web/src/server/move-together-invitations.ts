// Invitations (spec 3, checks 3, 4 and 8): a friend's booking is the only trigger, shouldNotify decides per friend, and
// her Home shows one open card at a time. Cards inside the app only; fixed words, never a reason. Owner: game.
// It must not import the private store: the bookings route reaches it.
import { now, today } from "@base/core";
import type { Sql } from "@base/db";
import type { Invitation, MemberHome } from "@base/shared";
import { shouldNotify, weekOf } from "./move-together-game.ts";
import { dayName } from "./move-together-stub.ts";
import { say } from "./move-together-words.ts";

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

/** After a new booking: one card for each of the booker's friends that shouldNotify lets through. Returns who got one. */
export async function inviteFriends(sql: Sql, bookerId: string, sessionId: string): Promise<string[]> {
  const [b] = await sql<{ name: string; shares: boolean }[]>`
    select u.name, m.sharing and not m.incognito as shares from member m join app_user u on u.id = m.id where m.id = ${bookerId}`;
  const [s] = await sql<{ date: string; start: string; activity: string; label: string }[]>`
    select si.date, si.start, si.activity, t.label from session_instance si join activity_type t on t.id = si.activity
    where si.id = ${sessionId}`;
  if (!b || !s) return [];
  const { monday, sunday } = weekOf(s.date);
  const weekday = WEEKDAYS[new Date(`${s.date}T12:00:00Z`).getUTCDay()]!;
  const friends = await sql<{ id: string; already_booked: boolean; rest_day: boolean; invited_today: number; declined: boolean; paused: boolean }[]>`
    select fm.id,
      exists (select 1 from booking x where x.member_id = fm.id and x.session_id = ${sessionId}) as already_booked,
      coalesce(p.rest_days @> jsonb_build_array(${weekday}::text), false) as rest_day,
      (select count(*) from invitation i where i.for_member = fm.id and left(i.at, 10) = ${today()})::int as invited_today,
      exists (select 1 from invitation i join session_instance w on w.id = i.session_id
        where i.for_member = fm.id and i.state = 'declined' and w.activity = ${s.activity}
          and w.date between ${monday} and ${sunday}) as declined,
      exists (select 1 from pause pa where pa.member_id = fm.id and pa.week = ${monday}) as paused
    from friendship f
    join member fm on fm.id = case when f.a = ${bookerId} then f.b else f.a end
    left join plan p on p.member_id = fm.id and p.status = 'approved'
    where ${bookerId} in (f.a, f.b)`;

  const vars = { friend: b.name, activity: s.label, start: s.start, day: dayName(s.date) };
  const text = s.date === today() ? say("invitation", vars) : say("invitationOn", vars);
  const invited: string[] = [];
  for (const f of friends) {
    const go = shouldNotify({
      bookerShares: b.shares, alreadyBooked: f.already_booked, restDay: f.rest_day, invitedToday: f.invited_today,
      declinedThisWeek: f.declined, pausedWeek: f.paused,
      // shortcut: her care level isn't stored anywhere yet (careLevel() runs per answer). Once it is, pass ease_off
      // here through a flag with no reason in it, since this module may not read the private store.
      easeOff: false,
    });
    if (!go) continue;
    await sql`insert into invitation (id, for_member, about_member, session_id, text, at)
      values (${`inv-${bookerId}-${f.id}-${sessionId}`}, ${f.id}, ${bookerId}, ${sessionId}, ${text}, ${now()})
      on conflict (id) do nothing`;
    invited.push(f.id);
  }
  return invited;
}

/** Her open card, if any: the oldest one still unanswered, for a session that hasn't started, from a friend who still
 *  shares. Newer cards wait behind it (at most one open card at a time). */
export async function openInvitations(sql: Sql, memberId: string): Promise<MemberHome["invitations"]> {
  const at = now();
  const rows = await sql<{ id: string; for_member: string; about_member: string; session_id: string; state: Invitation["state"];
    text: string; friend_name: string; activity: string; start: string }[]>`
    select i.id, i.for_member, i.about_member, i.session_id, i.state, i.text, u.name as friend_name, t.label as activity, si.start
    from invitation i
    join member am on am.id = i.about_member
    join app_user u on u.id = am.id
    join session_instance si on si.id = i.session_id
    join activity_type t on t.id = si.activity
    where i.for_member = ${memberId} and i.state = 'shown' and i.at <= ${at}
      and si.date || 'T' || si.start || ':00' > ${at} and am.sharing and not am.incognito
    order by i.at, i.id
    limit 1`;
  return rows.map((r) => ({
    id: r.id, forMember: r.for_member, aboutMember: r.about_member, sessionId: r.session_id, state: r.state, text: r.text,
    friendName: r.friend_name, activity: r.activity, start: r.start,
  }));
}

/** "Not this week": no more invitations for that activity until Monday. Nobody is told. Null when it isn't her card. */
export async function declineInvitation(sql: Sql, memberId: string, invitationId: string): Promise<Invitation | null> {
  const [r] = await sql<{ id: string; for_member: string; about_member: string; session_id: string; state: Invitation["state"]; text: string }[]>`
    update invitation set state = 'declined' where id = ${invitationId} and for_member = ${memberId} returning *`;
  return r ? { id: r.id, forMember: r.for_member, aboutMember: r.about_member, sessionId: r.session_id, state: r.state, text: r.text } : null;
}
