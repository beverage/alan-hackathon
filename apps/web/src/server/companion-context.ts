import type { Sql } from "@base/db";
import { extract, type Provider } from "@base/core";
import { z } from "zod";
import { WearableTopic } from "../../../../packages/shared/src/wearable-context.ts";

import { readCompanionContext } from "./move-together-private.ts";
import { say } from "./move-together-words.ts";
export { readCompanionContext };

type Topic = z.infer<typeof WearableTopic>;
type Metric = Exclude<Topic, "slow_week">;

const PATTERNS: Record<Topic, RegExp> = {
  steps: /\bsteps?\b/i,
  sleep_minutes: /\b(sleep|slept|sleeping)\b/i,
  resting_hr_bpm: /\b(heart rate|pulse)\b/i,
  slow_week: /\b(slow|slower|quiet|quieter) week\b/i,
};

/** The wearable topics her words name, in plain code. */
export const topicsIn = (question: string): Topic[] => WearableTopic.options.filter((t) => PATTERNS[t].test(question));

// Only the user's question goes to the intent model. Wearable values stay in the server-side tool result.
export async function lookupForQuestion(sql: Sql, model: Provider, memberKey: string, asOf: string, question: string) {
  const matches = topicsIn(question);
  const fallback = { topic: matches.length === 1 ? matches[0]! : null };
  const intent = await extract(model, {
    task: "companion.wearableTopic",
    instructions: "Choose the single wearable topic requested. Use null for unrelated or ambiguous questions.",
    schema: z.object({ topic: WearableTopic.nullable() }),
    input: question, fallback,
  });
  if (!intent.value.topic) return { status: "clarify" as const, topics: WearableTopic.options };
  return readCompanionContext(sql, memberKey, asOf, intent.value.topic);
}

const LABEL: Record<Metric, string> = { steps: "Steps", sleep_minutes: "Sleep", resting_hr_bpm: "Resting heart rate" };
const FORMAT: Record<Metric, (n: number) => string> = {
  steps: (n) => `${Math.round(n).toLocaleString("en-GB")} a day`,
  sleep_minutes: (n) => { const m = Math.round(n); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min a night`; },
  resting_hr_bpm: (n) => `${Math.round(n)} bpm`,
};
const longDay = (day: string) =>
  new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

/** Her answer to a question about her own wearable data, in fixed sentences only (AGENTS.md, rule 4): no model call,
 *  no interpretation. Null when her words name no wearable topic, so the caller carries on as before. */
export async function wearableAnswer(sql: Sql, memberId: string, today: string, question: string): Promise<string | null> {
  const topics = topicsIn(question);
  if (!topics.length) return null;
  if (topics.length > 1) return say("wearableClarify");
  const topic = topics[0]!;
  const ctx = await readCompanionContext(sql, memberId, today, topic);
  if (ctx.status === "unavailable") return say("wearableUnavailable");
  const through = say("wearableThrough", { through: longDay(ctx.dataThrough) });
  if (topic === "slow_week") {
    const w = ctx.evidence as { status: string; ratio_to_usual: number | null };
    const line = w.status === "detected" && w.ratio_to_usual != null
      ? say("wearableSlowWeek", { percent: Math.round(w.ratio_to_usual * 100) })
      : say(w.status === "not_detected" ? "wearableNoSlowWeek" : "wearableSlowWeekUnknown");
    return `${line} ${through}`;
  }
  const m = ctx.evidence as { mean_last_7_days: number | null; median_previous_28_days: number | null };
  if (m.mean_last_7_days == null) return say("wearableNone", { topic: LABEL[topic].toLowerCase() });
  const parts = [say("wearableLast7", { topic: LABEL[topic], value: FORMAT[topic](m.mean_last_7_days) })];
  if (m.median_previous_28_days != null) parts.push(say("wearableUsual", { usual: FORMAT[topic](m.median_previous_28_days) }));
  return [...parts, through].join(" ");
}
