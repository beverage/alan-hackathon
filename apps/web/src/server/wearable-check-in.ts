// Private device trends can prompt a check-in. These demo sensitivity margins control conversational noise
// only. They do not set a care level, change an activity plan or trigger a message to anyone else.
import type { z } from "zod";
import type { WearableMetrics } from "../../../../packages/shared/src/wearable-context.ts";
import { say } from "./move-together-words.ts";

type Metrics = z.infer<typeof WearableMetrics>;
export type WearableDay = { day: string; metrics: Metrics };

export const wearableCheckId = (member: string, monday: string) => `wearable-check/${member}/${monday}`;
export const isWearableCheck = (id: string) => id.startsWith("wearable-check/");

const rules = [
  { key: "steps", margin: 0.30, lower: "wearableFewerSteps", higher: "wearableMoreSteps" },
  { key: "sleep_minutes", margin: 0.20, lower: "wearableLessSleep", higher: "wearableMoreSleep" },
  { key: "resting_hr_bpm", margin: 0.10, lower: "wearableLowerPulse", higher: "wearableHigherPulse" },
] as const;

const priorDate = (day: string, days: number) =>
  new Date(Date.parse(day + "T00:00:00Z") - days * 86400000).toISOString().slice(0, 10);

/** Require three consecutive, independently dated observed days plus a corroborating week and a usable personal
 * baseline for each one. Overlapping seven-day summaries alone do not prove that three daily values changed. */
export function trendQuestion(days: WearableDay[], today: string): string | null {
  if (days.length !== 3 || days.some((d, i) => d.day !== priorDate(today, 3 - i))) return null;
  const changes: string[] = [];
  for (const rule of rules) {
    const directions = days.map(({ day, metrics }) => {
      const m = metrics[rule.key];
      const recent = m.mean_last_7_days, baseline = m.median_previous_28_days, actual = m.on_last_complete_day;
      if (m.last_observed_demo_day !== day || m.observed_days_last_7 < 5 || m.observed_days_previous_28 < 14 ||
        baseline === null || baseline <= 0 || recent === null || actual === null || actual < 0 || recent < 0 ||
        (rule.key !== "steps" && (actual === 0 || recent === 0))) return 0;
      if (Math.max(actual, recent) / baseline <= 1 - rule.margin) return -1;
      if (Math.min(actual, recent) / baseline >= 1 + rule.margin) return 1;
      return 0;
    });
    if (directions.every(d => d === -1)) changes.push(say(rule.lower));
    if (directions.every(d => d === 1)) changes.push(say(rule.higher));
  }
  return changes.length ? say("wearableCheck", { changes: new Intl.ListFormat("en", { type: "conjunction" }).format(changes) }) : null;
}
