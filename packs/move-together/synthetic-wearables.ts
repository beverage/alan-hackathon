// Invented prepared snapshots for a local rehearsal. All measurements and source assignments live in its disposable schema.
import { WearableEntry } from "../../packages/shared/src/wearable-context.ts";

export const scenarios = ["steps", "sleep", "resting-hr", "ordinary", "single-day", "sparse", "stale"] as const;
export type Scenario = typeof scenarios[number];

export function syntheticSnapshots(scenario: Scenario) {
  return [1, 2, 3].map((n) => {
    const demoDay = `2026-06-0${n + 1}`;
    const through = scenario === "stale" ? `2026-05-2${n}` : `2026-06-0${n}`;
    const metric = (usual: number, recent: number, latest = recent) => ({
      median_previous_28_days: usual,
      observed_days_previous_28: scenario === "sparse" ? 4 : 28,
      mean_last_7_days: recent,
      observed_days_last_7: scenario === "sparse" ? 2 : 7,
      on_last_complete_day: latest, last_observed_value: latest, last_observed_demo_day: through,
    });
    const steps = ["steps", "stale", "sparse"].includes(scenario) ? 4200 : 8000;
    const entry = WearableEntry.parse({
      age_band: "synthetic", device: "Synthetic rehearsal device",
      metrics: {
        steps: scenario === "single-day" && n === 3 ? metric(8000, 7400, 3800) : metric(8000, steps),
        sleep_minutes: metric(460, scenario === "sleep" ? 350 : 460),
        resting_hr_bpm: metric(60, scenario === "resting-hr" ? 68 : 60),
      },
      slow_week: {
        status: "insufficient_data", week_start_demo: "2026-06-01", known_from_demo: "2026-06-03",
        mon_tue_mean_steps: null, prior_comparable_weeks: 0, usual_mon_tue_mean_steps: null, ratio_to_usual: null,
      },
    });
    return { demo_day: demoDay, demo_data_through: through, entry };
  });
}
