// The demo screen's timeline: oldest first, ties left to right by lane, "together" on one row after its check-ins.
import { describe, expect, it } from "vitest";
import { ActionLog } from "@base/shared";
import { timeline } from "../app/projector/stream.ts";
import { demoSamples } from "../app/projector/demo.ts";
import { dayTime, nextStep, steps } from "../src/demo-steps.ts";
import actions from "../../../packs/move-together/fixtures/actions.json" with { type: "json" };

const log = ActionLog.parse(actions);

describe("demo timeline", () => {
  it("puts every hero's events in one order, oldest first, and keeps the last ones", () => {
    const all = timeline(demoSamples.here, [log, undefined, undefined], 50);
    expect(all).toHaveLength(log.items.length + 2);
    expect(all.map((e) => e.at)).toEqual([...all.map((e) => e.at)].sort());
    expect(timeline(demoSamples.here, [log], 3)).toEqual(all.slice(-3));
  });

  it("reads left to right at the same minute, and together comes after its check-ins on one row", () => {
    const p = { ...demoSamples.together, checkedIn: [{ name: "Léa", at: "2026-12-02T12:26:00" }, { name: "Marc", at: "2026-12-02T12:26:00" }] };
    const rows = timeline(p, []);
    expect(rows.map((e) => [e.text, e.lanes])).toEqual([
      ["Marc checked in", [1]],
      ["Léa checked in", [2]],
      ["Marc and Léa showed up together · week 4 · +30 Berries", [1, 2]],
    ]);
  });

  it("marks a refusal, drops people without a lane, and copes with nothing loaded", () => {
    const refused = { ...log, items: [{ ...log.items[0]!, outcome: "refused" as const }] };
    expect(timeline(undefined, [refused])[0]!.text).toBe(`Refused: ${log.items[0]!.text}`);
    expect(timeline({ ...demoSamples.empty, checkedIn: [{ name: "Tom", at: "2026-12-02T12:00:00" }] }, [])).toEqual([]);
    expect(timeline(undefined, [])).toEqual([]);
  });
});

describe("demo clock helpers", () => {
  it("finds the next step and formats the clock", () => {
    expect(nextStep("2026-11-28T12:00:00")).toBe(steps[0]);
    expect(nextStep(steps[0]!.at)).toBe(steps[1]);
    expect(nextStep("2099-01-01T00:00:00")).toBeNull();
    expect(dayTime("2026-12-02T12:25:00")).toBe("Wednesday 2 December · 12:25");
  });
});
