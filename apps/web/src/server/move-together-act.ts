// act(): the one path every companion action takes (companion.md, section 12). decide() first, every time; then the
// action through the same functions the manual routes use; then one row in her private log, whatever the outcome.
// Built so far: book and tell_friend, and undo for book. Owner: Alex's lane (cards/game.md).
// It reaches the private store, so only the member's own routes may import it (the private-store test checks).
import { randomUUID } from "node:crypto";
import { now } from "@base/core";
import type { Sql } from "@base/db";
import type { AgentAction, Booking, CareLevel } from "@base/shared";
import { book, unbook } from "./move-together-bookings.ts";
import { decide } from "./move-together-delegate.ts";
import { findAction, logAction, mandateLevel, markUndone, type LoggedAction } from "./move-together-private.ts";
import { dayName, refusalText, undoUntil } from "./move-together-stub.ts";
import { say } from "./move-together-words.ts";

export type ActInput = {
  memberId: string;
  action: "book" | "tell_friend";
  sessionId: string;
  /** tell_friend: who hears it. */
  friendId?: string;
  /** tell_friend: joining, or can't make it. */
  message?: "joining" | "cant_make";
  origin: AgentAction["origin"];
  /** She said yes to this action, on the card or in her words. */
  herYes: boolean;
  care: CareLevel;
};

export type ActResult = { line: AgentAction; booking: Booking | null };

type Facts = {
  name: string; sharing: boolean; incognito: boolean; activity: string; label: string; intensity: string; date: string;
  start: string; in_plan: boolean; dose_left: number;
};

/** Monday of the week holding this day. */
const monday = (date: string): string => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** What decide() needs, read from her rows and the session's. Null when the member or the session is unknown. */
async function facts(sql: Sql, memberId: string, sessionId: string): Promise<Facts | null> {
  const [s] = await sql<{ date: string }[]>`select date from session_instance where id = ${sessionId}`;
  if (!s) return null;
  const from = monday(s.date);
  const [f] = await sql<Facts[]>`
    select u.name, m.sharing, m.incognito, si.activity, t.label, t.intensity, si.date, si.start,
      coalesce(p.activity_types @> jsonb_build_array(jsonb_build_object('activityId', si.activity)), false) as in_plan,
      coalesce(p.weekly_dose, 0) - (select count(*) from booking b join session_instance w on w.id = b.session_id
        where b.member_id = m.id and w.date between ${from} and to_char(${from}::date + 6, 'YYYY-MM-DD'))::int as dose_left
    from member m join app_user u on u.id = m.id
    cross join session_instance si join activity_type t on t.id = si.activity
    left join plan p on p.member_id = m.id and p.status = 'approved'
    where m.id = ${memberId} and si.id = ${sessionId}`;
  return f ?? null;
}

/** One of her friends, by the name a moment shows. */
export async function friendIdByName(sql: Sql, memberId: string, name: string): Promise<string | null> {
  const [f] = await sql<{ id: string }[]>`
    select u.id from friendship fr join app_user u on u.id = case when fr.a = ${memberId} then fr.b else fr.a end
    where (fr.a = ${memberId} or fr.b = ${memberId}) and u.name = ${name}`;
  return f?.id ?? null;
}

export async function act(sql: Sql, input: ActInput): Promise<ActResult | null> {
  const f = await facts(sql, input.memberId, input.sessionId);
  if (!f) return null;
  const friend = input.friendId
    ? (await sql<{ name: string }[]>`select name from app_user where id = ${input.friendId}`)[0]?.name
    : undefined;
  if (input.action === "tell_friend" && !friend) return null;

  const d = decide({
    action: input.action, origin: input.origin, herYes: input.herYes,
    level: await mandateLevel(sql, input.memberId, input.action), care: input.care,
    incognito: f.incognito, sharing: f.sharing, inPlan: f.in_plan, doseLeft: f.dose_left,
    gentler: input.care === "ease_off" ? f.intensity === "low" : undefined,
  });
  const at = now();
  const vars = { member: f.name, activity: f.label, day: dayName(f.date), start: f.start };
  let booking: Booking | null = null;
  let created = false;
  let text: string;
  if (input.action === "book") {
    text = say("logBooked", vars);
    if (d.outcome === "done") {
      const made = await book(sql, input.memberId, input.sessionId);
      booking = made?.booking ?? null;
      created = made?.created ?? false;
    }
  } else {
    const message = say(input.message === "cant_make" ? "tellFriendCantMake" : "tellFriendJoining", vars);
    text = say("logTold", { friend: friend!, message });
    // An in-app card, the only way a friend hears anything. Fixed words, no reason (check 6).
    if (d.outcome === "done")
      await sql`insert into invitation (id, for_member, about_member, session_id, text, at)
        values (${`inv-${randomUUID()}`}, ${input.friendId!}, ${input.memberId}, ${input.sessionId}, ${message}, ${at})`;
  }

  const line: LoggedAction = {
    id: `ac-${randomUUID()}`, memberId: input.memberId, action: input.action, origin: input.origin, outcome: d.outcome,
    reason: d.reason, text: d.reason ? refusalText(d.reason, f.label) : text, sessionId: input.sessionId, at,
    // Only a booking this act created can be undone; a message already sent never can.
    undoUntil: created ? undoUntil(at, f.date, f.start) : null,
    params: { sessionId: input.sessionId, ...(input.friendId ? { friendId: input.friendId } : {}) },
  };
  await logAction(sql, line);
  const { params: _, ...shown } = line;
  return { line: shown, booking };
}

/** Undoes one line of her log: restores the state before it, then marks it undone. */
export async function undo(sql: Sql, memberId: string, actionId: string): Promise<"done" | "not_found" | "too_late"> {
  const a = await findAction(sql, memberId, actionId);
  if (!a) return "not_found";
  if (a.outcome !== "done" || !a.undoUntil || now() > a.undoUntil) return "too_late";
  // shortcut: undoing a booking doesn't tell the friend she won't come; add tell_friend "cant_make" with release_spot.
  if (a.action === "book" && a.params.sessionId) await unbook(sql, memberId, a.params.sessionId);
  await markUndone(sql, actionId, say("logUndone", { line: a.text }));
  return "done";
}
