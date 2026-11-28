// act(): the one path every companion action takes (companion.md, section 12). decide() first, every time; then the
// action through the same functions the manual routes use; then one row in her private log, whatever the outcome.
// Built so far: book, tell_friend, release_spot and the gentler swap, with undo for a booking and a freed spot. Owner: Alex's lane (cards/game.md).
// It reaches the private store, so only the member's own routes may import it (the private-store test checks).
import { randomUUID } from "node:crypto";
import { now } from "@base/core";
import type { QuerySql, Sql } from "@base/db";
import type { AgentAction, Booking, CareLevel } from "@base/shared";
import { undoMove } from "./move-together-reschedule.ts";
import { pauseWeek } from "./move-together-pauses.ts";
import { book, findBooking, unbook } from "./move-together-bookings.ts";
import { inviteFriends } from "./move-together-invitations.ts";
import { sharingFriends } from "./move-together-friends.ts";
import { decide, type Decision } from "./move-together-delegate.ts";
import { dropsToAsk } from "./move-together-backoff.ts";
import {
  findAction, isFree, latestCare, listActions, logAction, mandateLevel, markUndone, remember, sessionFacts, type LoggedAction,
} from "./move-together-private.ts";
import { dayName, refusalText, undoUntil } from "./move-together-stub.ts";
import { say } from "./move-together-words.ts";

export type ActInput = {
  memberId: string;
  /** swap_gentler is only the gate of swap(): logged when refused or asked, never when it lets the swap through. */
  action: "book" | "invite_friend" | "tell_friend" | "release_spot" | "swap_gentler";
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
  pattern_id: string | null; name: string; sharing: boolean; incognito: boolean; activity: string; label: string; intensity: string; date: string;
  start: string; in_plan: boolean; dose_left: number;
};

/** Monday of the week holding this day. */
const monday = (date: string): string => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** What decide() needs, read from her rows and the session's. Null when the member or the session is unknown. */
async function facts(sql: QuerySql, memberId: string, sessionId: string): Promise<Facts | null> {
  const [s] = await sql<{ date: string }[]>`select date from session_instance where id = ${sessionId}`;
  if (!s) return null;
  const from = monday(s.date);
  const [f] = await sql<Facts[]>`
    select si.pattern_id, u.name, m.sharing, m.incognito, si.activity, t.label, t.intensity, si.date, si.start,
      coalesce(p.activity_types @> jsonb_build_array(jsonb_build_object('activityId', si.activity)), false) as in_plan,
      coalesce(p.weekly_dose, 0) - (select count(*) from booking b join session_instance w on w.id = b.session_id
        where b.member_id = m.id and w.date between ${from} and to_char(${from}::date + 6, 'YYYY-MM-DD'))::int as dose_left
    from member m join app_user u on u.id = m.id
    cross join session_instance si join activity_type t on t.id = si.activity
    left join plan p on p.member_id = m.id and p.status = 'approved'
    where m.id = ${memberId} and si.id = ${sessionId}`;
  return f ?? null;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];

/** The session she means when she asks in her own words: the next one of that activity after now, on the weekday she
 *  named if she named one. Null when the timetable has none. */
export async function sessionMeant(sql: Sql, activity: string, words: string): Promise<string | null> {
  const day = WEEKDAYS.find((d) => new RegExp(`\\b${d}\\b`, "i").test(words));
  const t = now();
  const [s] = await sql<{ id: string }[]>`
    select id from session_instance where activity = ${activity} and (date || 'T' || start) > ${t.slice(0, 16)}
      ${day ? sql`and extract(dow from date::date) = ${WEEKDAYS.indexOf(day)}` : sql``}
    order by date, start limit 1`;
  return s?.id ?? null;
}

/** A refusal that names no session (a red flag, or an activity with no session to book): logged all the same. */
export async function refuse(
  sql: Sql, memberId: string, action: AgentAction["action"], reason: NonNullable<AgentAction["reason"]>, text: string, origin: AgentAction["origin"],
): Promise<AgentAction> {
  const line: LoggedAction = {
    id: `ac-${randomUUID()}`, memberId, action, origin, outcome: "refused", reason, text, sessionId: null, at: now(), undoUntil: null, params: {},
  };
  await logAction(sql, line);
  const { params: _, ...shown } = line;
  return shown;
}

/** A pause requested by the member goes through her mandate and the same write as the manual pause route. */
export async function actPauseWeek(sql: Sql, input: {
  memberId: string; week: string; origin: "proposal" | "said"; herYes: boolean; care: CareLevel;
}): Promise<{ line: AgentAction } | { status: 404 | 409; error: string }> {
  const [m] = await sql<{ sharing: boolean; incognito: boolean }[]>`select sharing, incognito from member where id = ${input.memberId}`;
  if (!m) return { status: 404, error: `no member ${input.memberId}` };
  const d = decide({ ...input, ...m, action: "pause_week", level: await mandateLevel(sql, input.memberId, "pause_week") });
  if (d.outcome === "done") {
    const result = await pauseWeek(sql, { memberId: input.memberId, week: input.week });
    if ("error" in result) return result;
  }
  const line: AgentAction = {
    id: `ac-${randomUUID()}`, memberId: input.memberId, action: "pause_week", origin: input.origin, outcome: d.outcome,
    reason: d.reason, text: d.reason ? refusalText(d.reason, "") : say(d.outcome === "asked" ? "askPause" : "feedYouPaused"),
    sessionId: null, at: now(), undoUntil: null,
  };
  await logAction(sql, { ...line, params: { week: input.week } });
  return { line };
}

/** One of her friends, by the name a moment shows. */
export async function friendIdByName(sql: Sql, memberId: string, name: string): Promise<string | null> {
  const [f] = await sql<{ id: string }[]>`
    select id from (${sharingFriends(sql, memberId)}) f where name = ${name}`;
  return f?.id ?? null;
}

export async function act(sql: QuerySql, input: ActInput): Promise<ActResult | null> {
  const f = await facts(sql, input.memberId, input.sessionId);
  if (!f) return null;
  const friend = input.friendId
    ? (await sql<{ name: string }[]>`select name from (${sharingFriends(sql, input.memberId)}) f where id = ${input.friendId}`)[0]?.name
    : undefined;
  if ((input.action === "tell_friend" || input.action === "invite_friend") && !friend) return null;
  if (input.action === "release_spot") {
    const [held] = await sql`select 1 from booking where member_id = ${input.memberId} and session_id = ${input.sessionId} and source = 'app'`;
    if (!held) return null; // nothing to free, nothing to log
  }

  let level = await mandateLevel(sql, input.memberId, input.action, f.pattern_id);
  // Backing off: two of these done on its own and undone by her, and it asks first again.
  if (level === "auto" && dropsToAsk(await listActions(sql, input.memberId, now())).includes(input.action)) level = "ask";
  const d = decide({
    action: input.action, origin: input.origin, herYes: input.herYes, level, care: input.care,
    incognito: f.incognito, sharing: f.sharing, inPlan: f.in_plan, doseLeft: f.dose_left,
    gentler: input.care === "ease_off" ? f.intensity === "low" : undefined,
    // Only what puts her in a session reads her calendar; freeing a spot never needs it.
    free: input.action === "book" || input.action === "invite_friend" || input.action === "swap_gentler" ? await isFree(sql, input.memberId, input.sessionId) : undefined,
  });
  const at = now();
  const vars = { member: f.name, activity: f.label, day: dayName(f.date), start: f.start };
  let booking: Booking | null = null;
  let created = false;
  let freed = false;
  let text: string;
  if (input.action === "swap_gentler") {
    text = "";
    if (d.outcome === "done") return { line: { ...line0(input, d, text, at), undoUntil: null }, booking: null };
  } else if (input.action === "release_spot") {
    text = say("logReleased", vars);
    if (d.outcome === "done") freed = await unbook(sql, input.memberId, input.sessionId);
  } else if (input.action === "book") {
    text = say(input.origin === "standing" ? "logStanding" : "logBooked", vars);
    if (d.outcome === "done") {
      const made = await book(sql, input.memberId, input.sessionId);
      booking = made?.booking ?? null;
      created = made?.created ?? false;
    }
  } else if (input.action === "invite_friend") {
    text = say("logInvited", { friend: friend!, activity: f.label });
    if (d.outcome === "done") {
      const held = await sql`select id from booking where member_id = ${input.memberId} and session_id = ${input.sessionId}
        and created_at <= ${at} for share`;
      if (!held.length || f.date + "T" + f.start <= at.slice(0, 16) || input.care !== "carry_on"
        || await latestCare(sql, input.friendId!, at) !== "carry_on"
        || !(await inviteFriends(sql, input.memberId, input.sessionId, input.friendId)).length) return null;
    }
  } else {
    const message = say(input.message === "cant_make" ? "tellFriendCantMake" : "tellFriendJoining", vars);
    text = say("logTold", { friend: friend!, message });
    // An in-app card, the only way a friend hears anything. Fixed words, no reason (check 6).
    if (d.outcome === "done")
      await sql`insert into invitation (id, for_member, about_member, session_id, text, at, requires_booking)
        values (${`inv-${randomUUID()}`}, ${input.friendId!}, ${input.memberId}, ${input.sessionId}, ${message}, ${at}, ${input.message !== "cant_make"})`;
  }

  const line: LoggedAction = {
    ...line0(input, d, d.reason ? refusalText(d.reason, f.label) : text, at),
    // Only a booking this act created, or a spot it freed, can be undone; a message already sent never can.
    undoUntil: created || freed ? undoUntil(at, f.date, f.start) : null,
    params: { sessionId: input.sessionId, ...(input.friendId ? { friendId: input.friendId } : {}) },
  };
  await logAction(sql, line);
  const { params: _, ...shown } = line;
  return { line: shown, booking };
}

const line0 = (input: ActInput, d: Decision, text: string, at: string): AgentAction => ({
  id: `ac-${randomUUID()}`, memberId: input.memberId, action: input.action, origin: input.origin, outcome: d.outcome,
  reason: d.reason, text, sessionId: input.sessionId, at, undoUntil: null,
});

export type SwapInput = {
  memberId: string;
  /** The booking to free, and the friend who was going with her. */
  from: string;
  fromFriendId: string | null;
  /** The gentler session, and the friend going to it. */
  to: string;
  toFriendId: string | null;
  care: CareLevel;
};

/** The gentler swap (demo step 2), on one yes: free `from` and tell that friend she can't make it, then book `to` and
 *  tell that friend she's joining. Each step is its own act(), so each passes decide() and has its own log line. */
export async function swap(sql: Sql, i: SwapInput): Promise<{ lines: AgentAction[]; booking: Booking | null } | null> {
  // The card is only shown at ease off: the swap is judged there, unless her words now say see a doctor.
  const base = { memberId: i.memberId, origin: "proposal" as const, herYes: true, care: i.care === "see_doctor" ? i.care : ("ease_off" as const) };
  return sql.begin(async tx => {
    // Serialize two answers to the same member's card and protect the source booking from a concurrent release.
    await tx`select id from member where id = ${i.memberId} for update`;
    const [source] = await tx`select 1 from booking where member_id = ${i.memberId} and session_id = ${i.from} and source = 'app' for update`;
    const existing = await findBooking(tx, i.memberId, i.to);
    const gate = await act(tx, { ...base, action: "swap_gentler", sessionId: i.to });
    if (!gate) return null;
    if (gate.line.outcome !== "done") return { lines: [gate.line], booking: null };
    if (existing && (!source || i.from === i.to)) return { lines: [], booking: existing };

    const lines: AgentAction[] = [];
    const step = async (input: ActInput) => {
      const r = await act(tx, input);
      if (r) lines.push(r.line);
      return r;
    };
    // Release first so swapping within a full weekly dose still works. All receipts and in-app messages
    // remain invisible until commit. A refused replacement rolls back to the original booking.
    await tx`savepoint before_swap`;
    const freed = await step({ ...base, action: "release_spot", sessionId: i.from });
    if (freed && freed.line.outcome !== "done") return { lines, booking: null };
    if (freed && i.fromFriendId)
      await step({ ...base, action: "tell_friend", message: "cant_make", friendId: i.fromFriendId, sessionId: i.from });
    const booked = await step({ ...base, action: "book", sessionId: i.to });
    if (!booked?.booking) {
      await tx`rollback to savepoint before_swap`;
      if (!booked || booked.line.outcome === "done") return null;
      await logAction(tx, { ...booked.line, params: { sessionId: i.to } });
      return { lines: [booked.line], booking: null };
    }
    if (!existing && i.toFriendId)
      await step({ ...base, action: "tell_friend", friendId: i.toFriendId, sessionId: i.to });
    return { lines, booking: booked.booking };
  });
}

/** Undoes one line of her log: restores the state before it, then marks it undone. */
export async function undo(sql: Sql, memberId: string, actionId: string): Promise<"done" | "not_found" | "too_late"> {
  const a = await findAction(sql, memberId, actionId);
  if (!a) return "not_found";
  if (a.outcome !== "done" || !a.undoUntil || now() > a.undoUntil) return "too_late";
  if (a.action === "move_booking") return undoMove(sql, a);
  // shortcut: undoing a booking doesn't tell the friend she won't come; add tell_friend "cant_make" with release_spot.
  if (a.action === "book" && a.params.sessionId) await unbook(sql, memberId, a.params.sessionId);
  // shortcut: a freed spot comes back even if the session filled up meanwhile; check spots_left once booking counts them.
  if (a.action === "release_spot" && a.params.sessionId) await book(sql, memberId, a.params.sessionId);
  await markUndone(sql, actionId, say("logUndone", { line: a.text }));
  // She didn't want it: that session's activity and hour weigh less (companion.md, section 13).
  const s = a.action === "book" && a.params.sessionId ? await sessionFacts(sql, a.params.sessionId) : null;
  if (s) await remember(sql, memberId, { kind: "undone", activity: s.activity, start: s.start }, now(), a.id);
  return "done";
}
