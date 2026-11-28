// Generate the member's cards from real events as the clock advances. IDs describe the event so a replay cannot duplicate it.
import type { Sql } from "@base/db";
import type { Moment } from "@base/shared";
import { weekOf } from "./move-together-game.ts";
import { easeOffEvents, latestCare, mandateLevel, repeatedYes, writeMoment } from "./move-together-private.ts";
import { candidatesFor } from "./move-together-sessions.ts";
import { momentLine } from "./move-together-words.ts";

type Session = NonNullable<Moment["session"]>;
type Kind = "afterwards" | "ease_off" | "dose_reached" | "standing_offer" | "welcome_back" | "friend_going";
type Event = { member_id: string; at: string; session_id: string; };

const proposal = [{ id: "yes", label: "Yes" }, { id: "not_this_one", label: "Not this one" }, { id: "not_now", label: "Not now" }];
const choices: Record<Kind, Moment["choices"]> = {
  afterwards: [{ id: "loved_it", label: "Loved it" }, { id: "fine", label: "It was fine" }, { id: "not_for_me", label: "Not for me" }],
  dose_reached: [{ id: "ok", label: "Thanks" }],
  standing_offer: [{ id: "yes", label: "Yes, every week" }, { id: "not_now", label: "Not now" }],
  ease_off: proposal, welcome_back: proposal, friend_going: proposal,
};

function card(memberId: string, at: string, kind: Kind, key: string, session: Session | null, vars: Record<string, string | number>): Moment {
  return {
    id: [kind, memberId, key].join("/"), memberId, at, kind, text: momentLine(kind, vars), session,
    friendName: typeof vars.friend === "string" ? vars.friend : null, replaces: null,
    action: kind === "ease_off" ? "swap_gentler" : kind === "afterwards" || kind === "dose_reached" ? null : "book",
    choices: choices[kind], feeling: false, words: kind === "afterwards",
  };
}

const shift = (wall: string, minutes: number) => new Date(Date.parse(wall + "Z") + minutes * 60_000).toISOString().slice(0, 19);
const sessionOf = (c: Session & { label: string }): Session => ({ id: c.id, name: c.name, activity: c.label, date: c.date, start: c.start });

async function attendance(sql: Sql, from: string, to: string) {
  const due = await sql<(Event & Session & { dose: number | null; attendance: number; week: string; completed_at: string })[]>`
    with attended as (
      select c.member_id, s.id as session_id, s.id, s.name, t.label as activity, s.date, s.start,
        to_char(greatest(c.at::timestamp, (s.date || ' ' || s.start)::timestamp + make_interval(mins => s.duration_min)),
          'YYYY-MM-DD"T"HH24:MI:SS') as completed_at,
        to_char(greatest(c.at::timestamp, (s.date || ' ' || s.start)::timestamp + make_interval(mins => s.duration_min + 30)),
          'YYYY-MM-DD"T"HH24:MI:SS') as at, p.weekly_dose as dose,
        to_char(date_trunc('week', s.date::date), 'YYYY-MM-DD') as week,
        row_number() over (partition by c.member_id, date_trunc('week', s.date::date) order by c.at, s.id)::int as attendance
      from check_in c join session_instance s on s.id = c.session_id join activity_type t on t.id = s.activity
      join member m on m.id = c.member_id and not m.incognito
      left join plan p on p.member_id = m.id and p.status = 'approved'
      where c.at <= ${to})
    select * from attended where (at > ${from} and at <= ${to}) or (attendance = dose and completed_at > ${from} and completed_at <= ${to}) order by at, session_id`;
  for (const e of due) {
    if (await latestCare(sql, e.member_id, to) === "see_doctor") continue;
    const s = { id: e.id, name: e.name, activity: e.activity, date: e.date, start: e.start };
    if (from < e.at && e.at <= to) await writeMoment(sql, card(e.member_id, e.at, "afterwards", s.id, s, { activity: s.activity }));
    if (e.dose && e.attendance === e.dose && from < e.completed_at && e.completed_at <= to)
      await writeMoment(sql, card(e.member_id, e.completed_at, "dose_reached", e.week, null, { dose: e.dose }));
  }
}

/** A friend's new booking raises at most one suggestion for the recipient. A recurring arrangement is offered on the
 * morning before the next session; a returning friend is announced only after the paused week has ended. */
async function friends(sql: Sql, from: string, to: string) {
  type FriendEvent = Event & { friend_id: string; name: string; date: string; start: string; pattern_id: string | null;
    booking_at: string; eve: string; week: string; resumed: boolean };
  const events = await sql<FriendEvent[]>`
    with booked as (
      select m.id as member_id, b.member_id as friend_id, u.name, b.session_id, b.created_at as booking_at, s.date, s.start, s.pattern_id,
        to_char(s.date::date - 1, 'YYYY-MM-DD') || 'T09:00:00' as eve,
        to_char(date_trunc('week', s.date::date), 'YYYY-MM-DD') as week,
        greatest(b.created_at, left(b.created_at, 10) || 'T09:00:00') as at,
        exists(select 1 from pause p where p.member_id = fm.id and p.week::date = date_trunc('week', s.date::date)::date - 7) as resumed
      from booking b join member fm on fm.id = b.member_id and fm.sharing and not fm.incognito
      join app_user u on u.id = fm.id join session_instance s on s.id = b.session_id
      join friendship f on f.a = fm.id or f.b = fm.id
      join member m on m.id = case when f.a = fm.id then f.b else f.a end and not m.incognito
      join plan p on p.member_id = m.id and p.status = 'approved'
      where b.created_at <= ${to} and s.date >= left(${from}, 10) and f.since <= left(${to}, 10)
        and not exists(select 1 from pause pp where pp.member_id in (m.id,fm.id) and pp.week::date = date_trunc('week',s.date::date)::date)
        and not exists(select 1 from booking mine where mine.member_id = m.id and mine.session_id = b.session_id and mine.created_at <= ${to}))
    select * from booked where (at > ${from} and at <= ${to}) or (eve > ${from} and eve <= ${to})
      or (resumed and week || 'T09:00:00' > ${from} and week || 'T09:00:00' <= ${to})
    order by at, session_id, friend_id`;
  for (const e of events) {
    const standing = e.pattern_id && await repeatedYes(sql, e.member_id, e.pattern_id, e.friend_id, e.eve < to ? e.eve : to);
    const kind = standing ? "standing_offer" : e.resumed ? "welcome_back" : "friend_going";
    let at = standing ? e.eve : e.at;
    if (e.resumed && !standing && at < e.week + "T09:00:00") at = e.week + "T09:00:00";
    if (at <= from || at > to || e.booking_at > at) continue;
    const level = await mandateLevel(sql, e.member_id, "book", e.pattern_id);
    if (level === "never" || (standing && level === "auto")) continue;
    const candidate = (await candidatesFor(sql, e.member_id, e.date, at)).candidates.find((s) => s.id === e.session_id && s.friendIds.includes(e.friend_id));
    if (!candidate) continue;
    const s = sessionOf(candidate);
    const key = standing ? e.pattern_id + "/" + e.friend_id : e.resumed ? e.friend_id + "/" + e.week : s.id;
    await writeMoment(sql, card(e.member_id, at, kind, key, s, { friend: e.name, activity: s.activity, start: s.start }), e.friend_id);
  }
}

async function gentler(sql: Sql, from: string, to: string) {
  // An answer entered at the current clock instant is available at the next step (one second later).
  for (const e of await easeOffEvents(sql, from, to)) {
    const at = shift(e.at, 1 / 60);
    if (await latestCare(sql, e.member_id, at) !== "ease_off") continue;
    const until = shift(at, 48 * 60);
    const [old] = await sql<(Session & { friend_id: string | null; friend: string | null })[]>`
      select s.id, s.name, t.label as activity, s.date, s.start, f.friend_id, f.friend
      from booking b join member m on m.id = b.member_id and not m.incognito
      join plan p on p.member_id = m.id and p.status = 'approved'
      join session_instance s on s.id = b.session_id join activity_type t on t.id = s.activity
      left join lateral (
        select fm.id as friend_id, u.name as friend from booking fb join member fm on fm.id = fb.member_id and fm.sharing and not fm.incognito
        join app_user u on u.id = fm.id join friendship x on (x.a=m.id and x.b=fm.id) or (x.b=m.id and x.a=fm.id)
        where fb.session_id = s.id and fb.created_at <= ${at} order by fm.id limit 1) f on true
      where b.member_id = ${e.member_id} and b.source = 'app' and b.created_at <= ${at} and t.intensity <> 'low'
        and s.date || 'T' || s.start || ':00' > ${at} and s.date || 'T' || s.start || ':00' <= ${until}
      order by s.date, s.start, s.id limit 1`;
    if (!old) continue;
    const end = weekOf(old.date).sunday;
    const booked = await sql<{ session_id: string }[]>`select session_id from booking where member_id = ${e.member_id} and created_at <= ${at}`;
    const mine = new Set(booked.map((r) => r.session_id));
    const options = [];
    for (let day = old.date; day <= end; day = shift(day + "T00:00:00", 1440).slice(0, 10)) {
      const { candidates } = await candidatesFor(sql, e.member_id, day, at, { releasing: old.id });
      options.push(...candidates.filter((s) => !mine.has(s.id)));
    }
    const pick = options.sort((a,b) => b.friendsGoing - a.friendsGoing || a.date.localeCompare(b.date) || a.start.localeCompare(b.start))[0];
    if (!pick) continue;
    const s = sessionOf(pick);
    const result = card(e.member_id, at, "ease_off", old.id, s, { from: old.activity, to: s.activity });
    result.replaces = { id: old.id, name: old.name, activity: old.activity, date: old.date, start: old.start, friendName: old.friend };
    result.friendName = pick.friendNames[0] ?? null;
    await writeMoment(sql, result, pick.friendIds[0] ?? null, old.friend_id);
  }
}

export async function dueEvents(sql: Sql, from: string, to: string) {
  if (to <= from) return;
  await attendance(sql, from, to);
  // A clock jump across days did not show her the skipped days' invitations. Do not count them as ignored.
  const today = to.slice(0, 10) + "T00:00:00";
  await friends(sql, from < today ? today : from, to);
  await gentler(sql, from, to);
}
