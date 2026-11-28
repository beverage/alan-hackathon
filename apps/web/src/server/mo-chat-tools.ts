import type { Sql } from "@base/db";
import { sentences } from "@base/core";
import type { SayResult } from "@base/shared";
import type { MoReadResult } from "./mo-chat.ts";
import { weeklyProgress } from "./weekly-progress.ts";
import { say } from "./move-together-words.ts";

const goalLine = sentences({
  remainingOne: "One more check-in will meet your activity target this week.",
  remaining: "You have {count} more check-ins to reach your activity target this week.",
  reached: "You’ve met this week’s activity target.",
});

/** Only confirmed attendance counts towards an approved weekly activity target. */
export async function remainingGoal(sql: Sql, memberId: string, at: string) {
  const progress = await weeklyProgress(sql, memberId, at);
  if (!progress?.personalised) return { text: say("speechNoGoal"), status: "empty" as const };
  const remaining = Math.max(0, progress.weeklyDose - progress.doneThisWeek);
  return remaining === 0 ? goalLine("reached") : remaining === 1 ? goalLine("remainingOne") : goalLine("remaining", { count: remaining });
}

export function readingResult(text: string): MoReadResult {
  const empty = [say("speechNoBookings"), say("speechNoMatch"), say("speechNoGoal"), say("speechNoPreferences"),
    say("wearableUnavailable"), say("wellbeingEmpty")];
  if (empty.some(line => text.startsWith(line)) || text.startsWith("Your device has no ")) return { text, status: "empty" };
  if ([say("wearableClarify"), say("whyWhich"), say("speechUnavailable")].includes(text)
      || text.startsWith("I can’t find an available")) return { text, status: "limited" };
  return { text, status: "available" };
}

export function receiptResult(result: SayResult, words: string) {
  const outcome = result.actions.some(action => action.outcome === "done") ? "available" : "limited";
  const topic = /\b(?:goal|target)\b/.test(words) ? "goal" : /\b(?:agenda|pause|schedule)\b/.test(words) ? "schedule"
    : /\b(?:invite|incognito|sharing)\b/.test(words) ? "sharing" : /\b(?:book|reserve|reschedule|cancel|release|spot)\b/.test(words) ? "booking"
    : /\b(?:remember|like|dislike|time)\b/.test(words) ? "preference" : undefined;
  return { text: result.message, status: outcome, topic } as const;
}

/** The price on the timetable is a list price. A booking does not prove payment or reimbursement. */
export async function sessionPrices(sql: Sql, member: string, at: string, ids: string[], activityId: string | undefined, bookings: boolean) {
  if (!bookings && !ids.length && !activityId) return "Which activity or listed session would you like a price for?";
  const rows = await sql<{label: string; date: string; start: string; price: string}[]>`
    select t.label, s.date, s.start, s.price_eur::text as price
    from session_instance s join activity_type t on t.id=s.activity
    where s.date || 'T' || s.start > ${at.slice(0, 16)}
      ${bookings ? sql`and exists (select 1 from booking b where b.member_id = ${member} and b.session_id=s.id and b.created_at <= ${at})` : sql``}
      ${activityId ? sql`and s.activity = ${activityId}` : sql``}
      ${ids.length ? sql`and s.id in ${sql(ids)}` : sql``}
    order by array_position(${ids}::text[], s.id), s.date, s.start, s.id
    ${bookings ? sql`` : sql`limit 5`}`;
  if (!rows.length) return "There’s no matching upcoming session price.";
  const lines = rows.map(r => `${r.label} on ${r.date} at ${r.start}: €${r.price} listed price.`);
  if (bookings) {
    const cents = rows.reduce((sum, r) => sum + Math.round(Number(r.price) * 100), 0);
    lines.push(`Total listed price for these bookings: €${(cents / 100).toFixed(2)}.`);
  }
  return lines.join("\n");
}
