// Standing bookings (companion.md, section 12, "How autonomy grows"; demo steps 4 and 5). A yes to the standing offer
// sets `book` to auto for one session pattern, with one friend. When the demo clock passes 24 hours before a session of
// that pattern, the companion books it through act() (decide() first, every time), tells the friend, and logs it with
// an undo until two hours before. A booked session she didn't check in to drops the standing booking back to ask
// first, without a word to her. Owner: Alex's lane (cards/game.md).
// It reaches the private store, so only her own routes and the demo clock's step may import it.
import type { Sql } from "@base/db";
import type { AgentAction } from "@base/shared";
import { act } from "./move-together-act.ts";
import { latestCare, setMandate, standingHandled, standingMandates, type Standing } from "./move-together-private.ts";

const hours = (t: string, h: number) => {
  const d = new Date(`${t}Z`);
  d.setUTCHours(d.getUTCHours() + h);
  return d.toISOString().slice(0, 19);
};

/** Her yes to the standing offer about this session: its pattern, and the friend going with her. */
export async function setStanding(sql: Sql, memberId: string, sessionId: string, friendId: string | null): Promise<Standing | null> {
  const [s] = await sql<{ pattern_id: string | null }[]>`select pattern_id from session_instance where id = ${sessionId}`;
  if (!s?.pattern_id) return null;
  const standing = { patternId: s.pattern_id, friendId };
  await setMandate(sql, memberId, "book", "auto", standing);
  return standing;
}

/** The standing bookings' share of a clock step from `from` to `to`: first the sessions that ended without her
 *  check-in, then the sessions that came within 24 hours. Safe to run twice for the same step. */
export async function dueStanding(sql: Sql, from: string, to: string): Promise<AgentAction[]> {
  if (to <= from) return [];
  const lines: AgentAction[] = [];
  for (const m of await standingMandates(sql)) {
    const handled = await standingHandled(sql, m.memberId);
    const sessions = await sql<{ id: string; date: string; start: string; ends_at: string; booked: boolean; checked_in: boolean }[]>`
      select si.id, si.date, si.start,
        to_char((si.date || ' ' || si.start)::timestamp + make_interval(mins => si.duration_min), 'YYYY-MM-DD"T"HH24:MI:SS') as ends_at,
        exists (select 1 from booking b where b.member_id = ${m.memberId} and b.session_id = si.id) as booked,
        exists (select 1 from check_in c where c.member_id = ${m.memberId} and c.session_id = si.id and c.at <= ${to}) as checked_in
      from session_instance si where si.pattern_id = ${m.patternId}
        and not exists (select 1 from pause p where p.member_id in (${m.memberId}, ${m.friendId})
          and p.week::date in (date_trunc('week', si.date::date)::date, date_trunc('week', ${to.slice(0, 10)}::date)::date))
      order by si.date`;

    // Booked by the standing booking, over, and she didn't come: no reproach, back to asking first.
    const missed = sessions.some((s) => handled.has(s.id) && s.booked && !s.checked_in && s.ends_at <= to);
    if (missed) {
      await setMandate(sql, m.memberId, "book", "ask", null);
      continue;
    }

    for (const s of sessions) {
      const at = hours(`${s.date}T${s.start}:00`, -24);
      if (!(from < at && at <= to) || `${s.date}T${s.start}:00` <= to || handled.has(s.id) || s.booked) continue;
      const care = await latestCare(sql, m.memberId, to);
      const made = await act(sql, { memberId: m.memberId, action: "book", sessionId: s.id, origin: "standing", herYes: false, care });
      if (!made) continue;
      lines.push(made.line);
      if (made.booking && m.friendId) {
        const told = await act(sql, {
          memberId: m.memberId, action: "tell_friend", friendId: m.friendId, sessionId: s.id, origin: "standing", herYes: false, care,
        });
        if (told) lines.push(told.line);
      }
    }
  }
  return lines;
}
