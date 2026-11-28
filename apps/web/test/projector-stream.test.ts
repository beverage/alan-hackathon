// The demo screen's stream: newest first, "together" above the check-in that made it, refusals marked.
import { describe, expect, it } from "vitest";
import { ActionLog, Moment } from "@base/shared";
import { only, stream } from "../app/projector/stream.ts";
import { demoSamples } from "../app/projector/demo.ts";
import { dayTime, nextStep, steps } from "../src/demo-steps.ts";
import actions from "../../../packs/move-together/fixtures/actions.json" with { type: "json" };
import moments from "../../../packs/move-together/fixtures/moments.json" with { type: "json" };

const log = ActionLog.parse(actions);

describe("demo stream", () => {
  it("merges the log and the check-ins, newest first, capped", () => {
    const rows = stream(demoSamples.here, log, 50);
    expect(rows).toHaveLength(log.items.length + 2);
    expect(rows.map((r) => r.at)).toEqual([...rows.map((r) => r.at)].sort().reverse());
    expect(stream(demoSamples.here, log, 3)).toHaveLength(3);
  });

  it("puts together above the last check-in", () => {
    const rows = stream(demoSamples.together, undefined);
    expect(rows[0]).toMatchObject({ kind: "together", text: "Marc and Léa showed up together · week 4 · +30 Berries" });
    expect(rows[1]).toMatchObject({ kind: "checkin", text: "Léa checked in" });
  });

  it("marks a refusal and copes with nothing loaded", () => {
    const refused = { ...log, items: [{ ...log.items[0]!, outcome: "refused" as const }] };
    expect(stream(undefined, refused)[0]!.text).toBe(`Refused: ${log.items[0]!.text}`);
    expect(stream(undefined, undefined)).toEqual([]);
  });

  it("shows the card open on the phone in time order, above a row of the same time, and none without one", () => {
    const card = Moment.parse(moments[0]!.moment); // Sophie's 12:25 card; Marc is in at 12:24, Léa at 12:26
    expect(stream(demoSamples.here, undefined, 8, card).map((r) => r.kind)).toEqual(["checkin", "moment", "checkin"]);
    const sameTime = { ...log, items: [{ ...log.items[0]!, at: card.at }] };
    expect(stream(undefined, sameTime, 8, card)[0]).toEqual({ at: card.at, text: card.text, kind: "moment" });
    expect(stream(undefined, undefined, 8, null)).toEqual([]);
  });
});

describe("one lane per hero", () => {
  it("keeps only that person's check-in, and together only if they were in it", () => {
    const lea = stream(only(demoSamples.together, "Léa"), undefined);
    expect(lea.map((r) => r.text)).toEqual(["Marc and Léa showed up together · week 4 · +30 Berries", "Léa checked in"]);
    expect(stream(only(demoSamples.together, "Sophie"), undefined)).toEqual([]);
    expect(only(undefined, "Léa")).toBeUndefined();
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
