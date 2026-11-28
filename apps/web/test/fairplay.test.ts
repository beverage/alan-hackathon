// Fair play (T4): the "why did I get this result?" example, and the route's numbers are totals only.
import { describe, expect, it } from "vitest";
import { FairPlay } from "@base/shared";
import { examplePlayers, score } from "../app/fairplay/example.ts";

const load = async (): Promise<unknown> =>
  (await import("../../../packs/move-together/fixtures/fairplay.json", { with: { type: "json" } })).default;

describe("fair-play example", () => {
  it("the steps ranking picks the player at 12,000; our rule gives the one who climbed 40% a winning week", () => {
    const [climber, flat] = score(examplePlayers);
    expect(climber).toMatchObject({ usual: 3000, thisWeek: 4200, stepsRank: 2, winningWeek: true });
    expect(climber.ratio).toBeCloseTo(1.4);
    expect(flat).toMatchObject({ usual: 12000, thisWeek: 12000, stepsRank: 1, winningWeek: true });
  });

  it("a week under 90% of usual is not a winning week", () => {
    const [p] = score([{ name: "Example", usual: 5000, thisWeek: 4400 }]);
    expect(p.winningWeek).toBe(false);
  });
});

describe("fair-play data", () => {
  it("the fixture parses and holds totals and shares, no per-user field", async () => {
    const f = FairPlay.parse(await load());
    expect(f.clusters).toHaveLength(4);
    const keys = f.clusters.flatMap((c) => Object.keys(c));
    expect(keys.some((k) => /id|sourceId|user_?id/i.test(k))).toBe(false);
    for (const c of f.clusters) {
      for (const x of [c.shareOfUsers, c.winsGroupOfTen, c.winningWeekRate]) expect(x).toBeGreaterThanOrEqual(0), expect(x).toBeLessThanOrEqual(1);
    }
  });
});
