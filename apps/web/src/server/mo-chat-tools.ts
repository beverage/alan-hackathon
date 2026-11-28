import { sentences } from "@base/core";
import type { SayResult } from "@base/shared";
import type { MoReadResult, MoReadTool } from "./mo-chat.ts";
import { say } from "./move-together-words.ts";

const coach = sentences({
  mental: "For a busy morning, you could put your phone aside for a minute and choose one thing to do first.",
  social: "A low-pressure way to reach out is to send someone you know a short hello.",
  physical: "If a short walk appeals to you, choose a familiar route and a time that feels manageable.",
});

export function everydayIdea(tool: MoReadTool, words: string) {
  if (tool === "mental") return /busy|hectic|rushed|scattered|frazzled/.test(words) ? coach("mental") : say("mentalStep");
  if (tool === "social") return /walk|neighbou?r/.test(words) ? coach("social") : say("socialStep");
  if (tool === "physical" && /walk|neighbou?r/.test(words) && !/schedule|available|session|class/.test(words)) return coach("physical");
  return null;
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
