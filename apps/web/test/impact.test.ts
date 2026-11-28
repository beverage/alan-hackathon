// Impact (companion.md, section 14): the route's numbers are totals only, the simulated lines come from the baseline
// and the stated assumptions, and the baseline script applies the plan's pool-week rules.
import { describe, expect, it } from "vitest";
import { FairPlay, Impact } from "@base/shared";
import { simulate } from "../app/impact/model.ts";
import { parseCsv, poolWeeks, type Steps } from "@packs/move-together/impact-baseline.ts";
import impact from "@packs/move-together/fixtures/impact.json" with { type: "json" };
import fairplay from "@packs/move-together/fixtures/fairplay.json" with { type: "json" };

describe("impact route", () => {
  it("returns the fixture: totals and rates, no id anywhere, and the catch rate is the fair-play back-test's", async () => {
    const res = await (await import("../app/api/metrics/route.ts")).GET();
    const d = Impact.parse(await res.json());
    expect(JSON.stringify(d)).not.toMatch(/"[a-z]*(id|sourceId)"\s*:|U\d{4}/i);
    expect(d.assumptions.lowWeeksCaught).toBe(FairPlay.parse(fairplay).slowWeekMonTue.caught);
  });
});

describe("simulate", () => {
  it("starts on the baseline, ends at the full uplift, and removes the caught weeks that turn round", () => {
    const weeks = simulate(Impact.parse(impact));
    const [first, last] = [weeks[0]!, weeks[weeks.length - 1]!];
    expect(first.stepsWith).toBe(first.steps);
    // The two assumptions come from the event study (impact.md, section 5): a session week, and one added session.
    expect(last.stepsWith).toBe(Math.round(last.steps * 1.1));
    expect(last.lowWeekShareWith).toBeCloseTo(last.lowWeekShare * (1 - 0.62 * 0.08));
  });
});

describe("baseline script", () => {
  // Five weeks from Monday 4 Aug 2025: `steady` walks 5,000 a day, `dips` walks 5,000 then 3,000 in the fifth.
  const days = (perWeek: number[]): Steps =>
    new Map(perWeek.flatMap((v, w) => Array.from({ length: 7 }, (_, d) => [new Date(Date.UTC(2025, 7, 4 + w * 7 + d)).toISOString().slice(0, 10), v] as const)));

  it("means over the pool, a low week under 70% of the previous four, and dates shifted by 364 days", () => {
    const [week] = poolWeeks([days([5000, 5000, 5000, 5000, 5000]), days([5000, 5000, 5000, 5000, 3000])], "2025-09-01", 1);
    expect(week).toEqual({ week: "2026-08-31", steps: 4000, lowWeekShare: 0.5 });
  });

  it("leaves out a week with under six days, and a person without three earlier weeks is not judged", () => {
    const short = days([5000, 5000, 5000, 5000, 1000]);
    short.delete("2025-09-06");
    short.delete("2025-09-07");
    const late: Steps = new Map([...days([0, 0, 0, 0, 2000])].filter(([day]) => day >= "2025-09-01"));
    const [week] = poolWeeks([short, late], "2025-09-01", 1);
    expect(week).toEqual({ week: "2026-08-31", steps: 2000, lowWeekShare: 0 });
  });

  it("reads a quoted cell that holds commas, and names a missing column", () => {
    expect(parseCsv('device,epoch_data_types\nwatch,"1000, 3000"\n', ["epoch_data_types"])).toEqual([{ device: "watch", epoch_data_types: "1000, 3000" }]);
    expect(() => parseCsv("a,b\n1,2\n", ["day"])).toThrow(/Missing column day; the file has a, b/);
  });
});
