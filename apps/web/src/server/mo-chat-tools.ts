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
