// Booking a session: the one function the manual route (POST /api/bookings) and the companion's act() both call, so
// a booking the companion makes and one she makes herself write the same row (companion.md, section 12, check 11).
// Server data, no health word. Owner: Alex's lane (cards/game.md).
import { now } from "@base/core";
import type { Sql } from "@base/db";
import type { Booking } from "@base/shared";

type Row = { id: string; member_id: string; session_id: string; created_at: string; source: Booking["source"] };
const toBooking = (r: Row): Booking => ({ id: r.id, memberId: r.member_id, sessionId: r.session_id, createdAt: r.created_at, source: r.source });

/** Books her into the session once. `created` is false when she was already booked (that row is returned).
 *  Null when the member or the session doesn't exist. */
export async function book(sql: Sql, memberId: string, sessionId: string): Promise<{ booking: Booking; created: boolean } | null> {
  const [known] = await sql`select (select count(*) from member where id = ${memberId})::int as m,
    (select count(*) from session_instance where id = ${sessionId})::int as s`;
  if (!known?.m || !known.s) return null;
  const [made] = await sql<Row[]>`insert into booking (id, member_id, session_id, created_at)
    values (${`bk-${memberId}-${sessionId}`}, ${memberId}, ${sessionId}, ${now()})
    on conflict (member_id, session_id) do nothing returning *`;
  if (made) return { booking: toBooking(made), created: true };
  const [had] = await sql<Row[]>`select * from booking where member_id = ${memberId} and session_id = ${sessionId}`;
  return { booking: toBooking(had!), created: false };
}

/** Frees her spot; false when there was none. Only a booking made in the app: history rows stay, so the demo reset
 *  (which deletes app rows only) never loses one. */
export async function unbook(sql: Sql, memberId: string, sessionId: string): Promise<boolean> {
  const r = await sql`delete from booking where member_id = ${memberId} and session_id = ${sessionId} and source = 'app'`;
  return r.count > 0;
}
