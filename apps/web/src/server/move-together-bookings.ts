// Booking a session: book() is the one function the manual route (POST /api/bookings) and the companion's act() both
// call, so a booking the companion makes and one she makes herself write the same row (companion.md, section 12,
// check 11). createBooking() adds what the confirmation screen shows (spec 3, check 2) and invites friends (checks 3
// and 4). Server data, no health word.
// Owner: Alex's lane (cards/game.md).
// shortcut: spots aren't counted; a full session can still be booked. Count app bookings against spots_left (and give
// them back on undo and reset) if a session can ever fill up in the demo.
import { now } from "@base/core";
import type { QuerySql, Sql } from "@base/db";
import type { Booking, BookingCreated, CreateBooking } from "@base/shared";
import { quote, weekOf } from "./move-together-game.ts";
import { inviteFriends } from "./move-together-invitations.ts";
import { say } from "./move-together-words.ts";

type Row = { id: string; member_id: string; session_id: string; created_at: string; source: Booking["source"] };
const toBooking = (r: Row): Booking => ({ id: r.id, memberId: r.member_id, sessionId: r.session_id, createdAt: r.created_at, source: r.source });

export async function findBooking(sql: QuerySql, memberId: string, sessionId: string): Promise<Booking | null> {
  const [row] = await sql<Row[]>`select * from booking where member_id = ${memberId} and session_id = ${sessionId}`;
  return row ? toBooking(row) : null;
}

/** Books her into the session once. `created` is false when she was already booked (that row is returned).
 *  Null when the member or the session doesn't exist. */
export async function book(sql: QuerySql, memberId: string, sessionId: string, bookingId = `bk-${memberId}-${sessionId}`): Promise<{ booking: Booking; created: boolean } | null> {
  const [known] = await sql`select (select count(*) from member where id = ${memberId})::int as m,
    (select count(*) from session_instance where id = ${sessionId})::int as s`;
  if (!known?.m || !known.s) return null;
  const [made] = await sql<Row[]>`insert into booking (id, member_id, session_id, created_at)
    values (${bookingId}, ${memberId}, ${sessionId}, ${now()})
    on conflict (member_id, session_id) do nothing returning *`;
  if (made) {
    // Joining is booking: her card for this session is answered, whichever way she booked.
    await sql`update invitation set state = 'joined' where for_member = ${memberId} and session_id = ${sessionId} and state = 'shown'`;
    return { booking: toBooking(made), created: true };
  }
  const had = await findBooking(sql, memberId, sessionId);
  return had && { booking: had, created: false };
}

/** Frees her spot; false when there was none. Only a booking made in the app: history rows stay, so the demo reset
 *  (which deletes app rows only) never loses one. */
export async function unbook(sql: QuerySql, memberId: string, sessionId: string): Promise<boolean> {
  const r = await sql`delete from booking where member_id = ${memberId} and session_id = ${sessionId} and source = 'app'`;
  return r.count > 0;
}

export type BookingOutcome = { created: boolean; result: BookingCreated } | { status: 404 | 409; error: string };

const names = (list: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(list);

/** The manual route: refuses a session that has started, books through book(), then says who's going, the Berries she
 *  can expect, the price and who will see it. */
export async function createBooking(sql: Sql, input: CreateBooking): Promise<BookingOutcome> {
  const { memberId, sessionId } = input;
  const [me] = await sql<{ sharing: boolean; incognito: boolean }[]>`select sharing, incognito from member where id = ${memberId}`;
  if (!me) return { status: 404, error: `no member "${memberId}"` };
  const [s] = await sql<{ date: string; start: string; price_eur: string }[]>`
    select date, start, price_eur from session_instance where id = ${sessionId}`;
  if (!s) return { status: 404, error: `no session "${sessionId}"` };
  const [had] = await sql`select 1 from booking where member_id = ${memberId} and session_id = ${sessionId}`;
  if (!had && `${s.date}T${s.start}:00` <= now()) return { status: 409, error: say("sessionStarted") };
  const made = (await book(sql, memberId, sessionId))!;
  // shortcut: only a booking made here invites friends; the companion tells them through act()'s tell_friend instead,
  // so one booking never sends two cards. Move this into book() if the companion should invite too.
  if (made.created) await sql.begin(tx => inviteFriends(tx, memberId, sessionId));
  return { created: made.created, result: { booking: made.booking, ...(await confirmation(sql, memberId, sessionId))! } };
}

/** What she reads beside a session, booked or not: which friends are going (only those who share), the Berries a
 *  check-in would pay, the price and who will see it. Null when she or the session doesn't exist. */
export async function confirmation(sql: Sql, memberId: string, sessionId: string): Promise<Omit<BookingCreated, "booking"> | null> {
  const [me] = await sql<{ sharing: boolean; incognito: boolean }[]>`select sharing, incognito from member where id = ${memberId}`;
  const [s] = await sql<{ date: string; price_eur: string; booked: boolean }[]>`
    select date, price_eur, exists (select 1 from booking where member_id = ${memberId} and session_id = ${sessionId}) as booked
    from session_instance where id = ${sessionId}`;
  if (!me || !s) return null;

  // Her friends: who's booked on this session (only those who share), and their pair multiplier with her.
  // Up to now(), as the feed: a booking the demo clock hasn't reached yet isn't "going".
  const friends = await sql<{ name: string; going: boolean; shares: boolean; multiplier: string | null }[]>`
    select u.name,
           exists (select 1 from booking b where b.member_id = fm.id and b.session_id = ${sessionId} and b.created_at <= ${now()}) as going,
           fm.sharing and not fm.incognito as shares,
           p.multiplier
    from friendship f
    join member fm on fm.id = case when f.a = ${memberId} then f.b else f.a end
    join app_user u on u.id = fm.id
    left join pair_streak p on p.a = f.a and p.b = f.b
    where ${memberId} in (f.a, f.b)
    order by u.name`;
  const going = friends.filter((f) => f.going && f.shares);

  const { monday, sunday } = weekOf(s.date);
  const [plan] = await sql<{ weekly_dose: number }[]>`
    select weekly_dose from plan where member_id = ${memberId} and status = 'approved'`;
  const [week] = await sql<{ n: number }[]>`
    select count(*)::int as n from booking b join session_instance si on si.id = b.session_id
    where b.member_id = ${memberId} and si.date between ${monday} and ${sunday}`;
  // Before she books, this session would count towards the week's dose too.
  const beyondDose = !!plan && week!.n + (s.booked ? 0 : 1) > plan.weekly_dose;

  const price = Number(s.price_eur);
  const seen = me.sharing && !me.incognito && friends.length > 0;
  return {
    friendsGoing: going.map((f) => f.name),
    expected: quote(going.map((f) => ({ name: f.name, multiplier: Number(f.multiplier ?? 1) })), beyondDose),
    price: price === 0 ? say("free") : say("pricePaidAtClub", { price }),
    friendsWillSee: seen ? say("friendsWillSee", { friends: names(friends.map((f) => f.name)) }) : say("nobodySees"),
  };
}
