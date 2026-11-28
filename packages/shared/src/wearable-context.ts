import { z } from "zod";

const day = z.iso.date();
const nullableNumber = z.number().nullable();
const metric = z.object({
  last_observed_demo_day: day.nullable(),
  last_observed_value: nullableNumber,
  on_last_complete_day: nullableNumber,
  mean_last_7_days: nullableNumber,
  observed_days_last_7: z.int().min(0).max(7),
  median_previous_28_days: nullableNumber,
  observed_days_previous_28: z.int().min(0).max(28),
});

export const WearableMetrics = z.object({
  steps: metric,
  sleep_minutes: metric,
  resting_hr_bpm: metric,
});

export const SlowWeek = z.object({
  status: z.enum(["detected", "not_detected", "insufficient_data"]),
  week_start_demo: day,
  known_from_demo: day,
  mon_tue_mean_steps: nullableNumber,
  prior_comparable_weeks: z.int().min(0).max(4),
  usual_mon_tue_mean_steps: nullableNumber,
  ratio_to_usual: nullableNumber,
});

export const WearableTopic = z.enum(["steps", "sleep_minutes", "resting_hr_bpm", "slow_week"]);
export const WearableEntry = z.object({
  age_band: z.string(), device: z.string(), metrics: WearableMetrics, slow_week: SlowWeek,
});
