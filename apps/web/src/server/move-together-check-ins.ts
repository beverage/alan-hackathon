// Check-ins (spec 4, checks 1, 2, 3, 6 and 7): she scans the club's QR or types the code under the sticker, or scans a
// friend's Profile QR (then both are checked in, demo-script.md to-do 4), during a session she booked, from 15 minutes before the start until the end. Everyone checked in to the session is paid by
// rewardFor, one ledger entry each, topped up when a friend arrives later. Server data, no health word. Owner: game.
// The pair's new streak isn't written here: saveStreaks() does that when the week turns. Here it's only shown.
import { now } from "@base/core";
import type { Sql } from "@base/db";
import type { CheckInResult, CreateCheckIn } from "@base/shared";
import { multiplierNextWeek, rewardFor, weekOf, type FriendThere } from "./move-together-game.ts";
import { say } from "./move-together-words.ts";

type Session = { id: string; date: string; start: string; duration_min: number };
export type CheckInOutcome = { created: boolean; result: CheckInResult } | { status: 400 | 404 | 409; error: string };

const plusMinutes = (wall: string, min: number) => new Date(new Date(`${wall}Z`).getTime() + min * 60_000).toISOString().slice(0, 19);
const windowOf = (s: Session) => {
  const start = `${s.date}T${s.start}:00`;
  return { opens: plusMinutes(start, -15), ends: plusMinutes(start, s.duration_min) };
};
const isOpen = (s: Session, at: string) => {
  const w = windowOf(s);
  return at >= w.opens && at <= w.ends;
};

export async function checkIn(sql: Sql, input: CreateCheckIn): Promise<CheckInOutcome> {
  const at = now();
  const { memberId } = input;
  const [me] = await sql<{ shares: boolean }[]>`select sharing and not incognito as shares from member where id = ${memberId}`;
  if (!me) return { status: 404, error: `no member "${memberId}"` };

  let session: Session;
  if (input.method === "friend") {
    const [friend] = await sql<{ id: string; shares: boolean }[]>`
      select id, sharing and not incognito as shares from member where code = ${input.code}`;
    if (!friend) return { status: 404, error: say("noOneHasCode") };
    if (friend.id === memberId) return { status: 400, error: say("ownCode") };
    const both = await sql<Session[]>`
      select si.id, si.date, si.start, si.duration_min from booking b
      join booking fb on fb.session_id = b.session_id and fb.member_id = ${friend.id}
      join session_instance si on si.id = b.session_id
      where b.member_id = ${memberId} order by si.date, si.start`;
    const open = both.find((s) => isOpen(s, at));
    if (!open) return { status: 409, error: say("noSessionTogether") };
    session = open;
    // The friend whose code was scanned is checked in too, first, so the scanner's result already counts them.
    await sql`insert into check_in (id, member_id, session_id, at, method, shared)
      values (${`ci-${friend.id}-${session.id}`}, ${friend.id}, ${session.id}, ${at}, 'friend', ${friend.shares})
      on conflict (member_id, session_id) do nothing`;
  } else if (input.method === "qr") {
    const [s] = await sql<Session[]>`select id, date, start, duration_min from session_instance where id = ${input.sessionId}`;
    if (!s) return { status: 404, error: `no session "${input.sessionId}"` };
    const [state] = await sql<{ booked: boolean; done: boolean }[]>`select
      exists (select 1 from booking where member_id = ${memberId} and session_id = ${s.id}) as booked,
      exists (select 1 from check_in where member_id = ${memberId} and session_id = ${s.id}) as done`;
    if (!state!.done) {
      if (!state!.booked) return { status: 409, error: say("notBooked") };
      const w = windowOf(s);
      if (at < w.opens) return { status: 409, error: say("checkInNotYet", { opens: w.opens.slice(11, 16) }) };
      if (at > w.ends) return { status: 409, error: say("checkInOver") };
    }
    session = s;
  } else {
    const mine = await sql<Session[]>`
      select si.id, si.date, si.start, si.duration_min from booking b
      join session_instance si on si.id = b.session_id join club c on c.id = si.club_id
      where b.member_id = ${memberId} and c.checkin_code = ${input.code}`;
    const open = mine.find((s) => isOpen(s, at));
    if (!open) return { status: 409, error: say("noSessionForCode") };
    session = open;
  }

  const [made] = await sql`insert into check_in (id, member_id, session_id, at, method, shared)
    values (${`ci-${memberId}-${session.id}`}, ${memberId}, ${session.id}, ${at}, ${input.method}, ${me.shares})
    on conflict (member_id, session_id) do nothing returning id`;
  const paid = await payEveryone(sql, session);
  const mineNow = paid.find((p) => p.memberId === memberId)!;
  const [row] = await sql<{ id: string; at: string; method: CheckInResult["checkIn"]["method"] }[]>`
    select id, at, method from check_in where member_id = ${memberId} and session_id = ${session.id}`;
  return {
    created: !!made,
    result: {
      checkIn: { id: row!.id, memberId, sessionId: session.id, at: row!.at, method: row!.method },
      together: mineNow.friends.map((f) => f.name),
      berries: { base: mineNow.reward.base, multiplier: mineNow.reward.multiplier, amount: mineNow.reward.amount, formula: mineNow.reward.formula },
      pairs: mineNow.friends.map((f) => ({ friendName: f.name, multiplierNextWeek: multiplierNextWeek(f.multiplier, true) })),
      planProgress: { done: mineNow.doneThisWeek, dose: mineNow.dose },
    },
  };
}

/** Pays each member checked in to the session: one ledger entry per member and session, recomputed so that a friend
 *  who arrives later tops up those already there. Friends count as together only when both share (sharing on, not
 *  incognito); an incognito member still earns the base Berries. */
async function payEveryone(sql: Sql, s: Session) {
  const present = await sql<{ member_id: string; name: string; shares: boolean }[]>`
    select c.member_id, u.name, m.sharing and not m.incognito as shares
    from check_in c join member m on m.id = c.member_id join app_user u on u.id = m.id
    where c.session_id = ${s.id}`;
  const ids = present.map((p) => p.member_id);
  const pairs = await sql<{ a: string; b: string; multiplier: string }[]>`
    select f.a, f.b, coalesce(p.multiplier, 1) as multiplier from friendship f
    left join pair_streak p on p.a = f.a and p.b = f.b
    where f.a in ${sql(ids)} and f.b in ${sql(ids)}`;
  const byId = new Map(present.map((p) => [p.member_id, p]));
  const { monday, sunday } = weekOf(s.date);

  const out = [];
  for (const p of present) {
    const friends: FriendThere[] = p.shares
      ? pairs
          .flatMap((x) => {
            const f = byId.get(x.a === p.member_id ? x.b : x.b === p.member_id ? x.a : "");
            return f?.shares ? [{ name: f.name, multiplier: Number(x.multiplier) }] : [];
          })
          .sort((a, b) => a.name.localeCompare(b.name))
      : [];
    // Her check-ins this week, in session order: the ones after her dose earn nothing.
    const [w] = await sql<{ dose: number | null; upto: number; week_total: number }[]>`select
      (select weekly_dose from plan where member_id = ${p.member_id} and status = 'approved') as dose,
      (select count(*) from check_in c join session_instance si on si.id = c.session_id where c.member_id = ${p.member_id}
        and si.date between ${monday} and ${sunday} and si.date || si.start <= ${s.date + s.start})::int as upto,
      (select count(*) from check_in c join session_instance si on si.id = c.session_id where c.member_id = ${p.member_id}
        and si.date between ${monday} and ${sunday})::int as week_total`;
    const reward = rewardFor({ kind: "session", friends, beyondDose: w!.dose !== null && w!.upto > w!.dose });
    if (reward.amount > 0)
      await sql`insert into ledger_entry (id, member_id, kind, session_id, base, multiplier, amount, at)
        values (${`le-${p.member_id}-${s.id}`}, ${p.member_id}, ${reward.kind}, ${s.id}, ${reward.base}, ${reward.multiplier},
          ${reward.amount}, ${now()})
        on conflict (id) do update set kind = excluded.kind, multiplier = excluded.multiplier, amount = excluded.amount`;
    out.push({ memberId: p.member_id, friends, reward, doneThisWeek: w!.week_total, dose: w!.dose ?? 0 });
  }
  return out;
}
