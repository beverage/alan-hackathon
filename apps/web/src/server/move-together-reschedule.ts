// Moving a spot is one member-authorized action. Keep the old booking until the replacement is secured.
import { randomUUID } from "node:crypto";
import { now } from "@base/core";
import type { QuerySql, Sql } from "@base/db";
import type { AgentAction, CareLevel } from "@base/shared";
import { book, unbook } from "./move-together-bookings.ts";
import { decide } from "./move-together-delegate.ts";
import { findAction, latestCare, logAction, mandateLevel, markUndone, type LoggedAction } from "./move-together-private.ts";
import { candidatesFor } from "./move-together-sessions.ts";
import { refusalText, undoUntil } from "./move-together-stub.ts";
import { say } from "./move-together-words.ts";

type Slot = { date: string; start: string };
type Result = { message: string; line?: AgentAction };

async function lockSlots(sql: QuerySql, ids: string[]) {
  await sql`select id from session_instance where id in ${sql(ids)} order by id for update`;
}

async function available(sql: QuerySql, member: string, from: string, to: string) {
  const [row] = await sql`select 1 from session_instance s where s.id = ${to}
    and s.spots_left > (select count(*) from booking where session_id = s.id)
    and not exists (select 1 from booking b join session_instance x on x.id = b.session_id
      where b.member_id = ${member} and b.session_id <> ${from} and x.date = s.date and
      (s.start::time, make_interval(mins => s.duration_min)) overlaps (x.start::time, make_interval(mins => x.duration_min)))
    and not exists (select 1 from check_in where member_id = ${member} and session_id in (${from}, ${to}))`;
  return !!row;
}

export async function moveBooking(sql: Sql, member: string, activity: string, from: Slot, to: Slot | null,
  friend: string | undefined, care: CareLevel): Promise<Result> {
  const at = now();
  return sql.begin(async tx => {
    const [me] = await tx`select sharing, incognito from member where id = ${member} for update`;
    const sources = await tx<{ id: string; booking: string }[]>`select s.id, b.id as booking from booking b join session_instance s on s.id=b.session_id
      where b.member_id=${member} and b.source='app' and b.created_at <= ${at} and s.activity=${activity}
        and s.date=${from.date} and s.start=${from.start} and s.date || 'T' || s.start > ${at.slice(0, 16)} for update of b`;
    if (sources.length !== 1) return { message: say("moveNoSource") };
    const source = sources[0]!;
    const [plan] = await tx`select 1 from plan where member_id = ${member} and status='approved'
      and activity_types @> jsonb_build_array(jsonb_build_object('activityId', ${activity}::text))`;
    const decision = decide({ action: "move_booking", origin: "said", herYes: true, care, inPlan: !!plan,
      incognito: me!.incognito, sharing: me!.sharing, level: await mandateLevel(tx, member, "move_booking") });
    const base = { id: "ac-" + randomUUID(), memberId: member, action: "move_booking", origin: "said", at, ...decision } as const;
    if (decision.reason) {
      const line = { ...base, sessionId: source.id, undoUntil: null, text: refusalText(decision.reason, activity) };
      await logAction(tx, { ...line, params: {} });
      return { message: line.text, line };
    }
    const dates = to ? [to.date] : (await tx<{date: string}[]>`select distinct date from session_instance
      where activity=${activity} and date >= ${from.date} order by date`).map(r => r.date);
    for (const date of dates) {
      const { candidates } = await candidatesFor(tx, member, date, at, { releasing: source.id, spokenCare: care });
      const matching = candidates.filter(c => c.activity === activity && c.id !== source.id &&
        (to ? c.start === to.start : date > from.date || c.start > from.start) &&
        (!friend || c.friendNames.some(name => name.toLowerCase() === friend))).sort((a,b) => a.start.localeCompare(b.start) || a.id.localeCompare(b.id));
      if (to && matching.length !== 1) break;
      for (const target of matching) {
        await lockSlots(tx, [source.id, target.id]);
        if (!await available(tx, member, source.id, target.id)) continue;
        const made = await book(tx, member, target.id, "bk-" + randomUUID());
        if (!made?.created) continue;
        if (!await unbook(tx, member, source.id)) throw new Error("Source booking changed during move");
        const first = from.date + from.start < date + target.start ? from : { date, start: target.start };
        const line = { ...base, sessionId: target.id, undoUntil: undoUntil(at, first.date, first.start),
          text: say("movedBooking", { activity: target.label, from: from.date + " at " + from.start, to: date + " at " + target.start, venue: target.name }) };
        await logAction(tx, { ...line, params: { from: source.id, to: target.id, originalBooking: source.booking, movedBooking: made.booking.id } });
        return { message: line.text, line };
      }
    }
    return { message: say("moveNoSlot") };
  });
}

export async function undoMove(sql: Sql, action: LoggedAction): Promise<"done" | "too_late"> {
  const member = action.memberId;
  return sql.begin(async tx => {
    await tx`select id from member where id = ${member} for update`;
    const current = await findAction(tx, member, action.id);
    if (current?.outcome !== "done" || !current.undoUntil || now() > current.undoUntil) return "too_late";
    const { from, to, movedBooking, originalBooking } = current.params;
    if (!from || !to || !movedBooking || !originalBooking) return "too_late";
    await lockSlots(tx, [from, to]);
    const [own] = await tx`select 1 from booking where id=${movedBooking} and member_id=${member} and session_id=${to} for update`;
    if (!own || !await available(tx, member, to, from)) return "too_late";
    const [s] = await tx<{date:string}[]>`select s.date from session_instance s join plan p on p.member_id = ${member}
      and p.status = 'approved' and p.activity_types @> jsonb_build_array(jsonb_build_object('activityId', s.activity))
      where s.id = ${from} for share of p`;
    if (!s) return "too_late";
    const { candidates } = await candidatesFor(tx, member, s.date, now(), { releasing: to, spokenCare: await latestCare(tx, member, now()) });
    if (!candidates.some(c => c.id === from)) return "too_late";
    if (!(await book(tx, member, from, originalBooking))?.created) return "too_late";
    await unbook(tx, member, to);
    await markUndone(tx, action.id, say("logUndone", { line: action.text }));
    return "done";
  });
}
