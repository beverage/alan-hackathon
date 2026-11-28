import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { syntheticSnapshots } from "../../../packs/move-together/synthetic-wearables.ts";

describe("invented wearable rehearsal snapshots", () => {
  it("requires an explicitly selected local database even if the app has a database URL", async () => {
    const run = (url: string) => promisify(execFile)(process.execPath, ["scripts/rehearse-wearables.ts", "steps"], {
      env: { ...process.env, DATABASE_URL: "postgresql://localhost/production", REHEARSAL_DATABASE_URL: url },
    });
    await expect(run("")).rejects.toMatchObject({ stderr: expect.stringContaining("Set REHEARSAL_DATABASE_URL") });
    await expect(run("postgresql://example.invalid/rehearsal")).rejects.toMatchObject({
      stderr: expect.stringContaining("requires a local Postgres socket or loopback host"),
    });
  });

  it("uses three complete, consecutive days and the same personal baseline", () => {
    const days = syntheticSnapshots("sleep");
    expect(days.map(d => d.demo_data_through)).toEqual(["2026-06-01", "2026-06-02", "2026-06-03"]);
    for (const { demo_day, demo_data_through, entry } of days) {
      expect(demo_data_through < demo_day).toBe(true);
      expect(entry.device).toContain("Synthetic");
      expect(entry.metrics.sleep_minutes).toMatchObject({
        median_previous_28_days: 460, mean_last_7_days: 350, on_last_complete_day: 350,
        last_observed_demo_day: demo_data_through, observed_days_last_7: 7, observed_days_previous_28: 28,
      });
    }
  });

  it("separates a single changed reading from sustained, sparse, and stale observations", () => {
    const steps = (scenario: Parameters<typeof syntheticSnapshots>[0]) => syntheticSnapshots(scenario).map(s => s.entry.metrics.steps);
    expect(steps("ordinary").every(m => m.mean_last_7_days === m.median_previous_28_days)).toBe(true);
    expect(steps("steps").every(m => m.mean_last_7_days === 4200)).toBe(true);
    expect(steps("single-day").map(m => m.last_observed_value)).toEqual([8000, 8000, 3800]);
    expect(steps("sparse").every(m => m.observed_days_last_7 === 2)).toBe(true);
    expect(steps("stale").every(m => m.last_observed_demo_day!.startsWith("2026-05"))).toBe(true);
  });
});
