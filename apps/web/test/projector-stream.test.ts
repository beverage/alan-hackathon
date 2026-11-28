// The demo screen's timeline: oldest first, ties left to right by lane, "together" on one row after its check-ins,
// and what the screen has shown stays until the clock goes back past it.
import { describe, expect, it } from "vitest";
import { ActionLog, Moment } from "@base/shared";
import { remember, timeline } from "../app/projector/stream.ts";
import { demoSamples } from "../app/projector/demo.ts";
import { currentStep, dayTime, nextStep, steps } from "../src/demo-steps.ts";
import actions from "../../../packs/move-together/fixtures/actions.json" with { type: "json" };
import moments from "../../../packs/move-together/fixtures/moments.json" with { type: "json" };

const log = ActionLog.parse(actions);
// Sophie's first two cards of the demo, at 12:25 and 13:45 on the Wednesday.
const [first, second] = moments.map((m) => Moment.parse(m.moment)) as [Moment, Moment];

describe("demo timeline", () => {
  it("puts every hero's events in one order, oldest first", () => {
    const all = timeline(demoSamples.here, [log, undefined, undefined]);
    expect(all).toHaveLength(log.items.length + 2);
    expect(all.map((e) => e.at)).toEqual([...all.map((e) => e.at)].sort());
  });

  it("puts the open card in its hero's lane, above what she did at the same time", () => {
    const yes = { ...log, items: [{ ...log.items[0]!, at: first.at }] };
    expect(timeline(undefined, [yes], [first]).map((e) => [e.kind, e.lanes])).toEqual([["moment", [0]], ["companion", [0]]]);
    expect(timeline(undefined, [], [null, undefined])).toEqual([]);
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

describe("what the demo screen remembers", () => {
  const kinds = (events: { kind: string }[]) => events.map((e) => e.kind);
  // Step 1: Marc is in at 12:24, her first card comes at 12:25, Léa is in at 12:26.
  const step1 = remember([], timeline(demoSamples.here, [], [first]), "2026-12-02T12:30:00");
  // Step 2: the session is over, so its check-ins are gone from the route; she said yes at 12:25, and the next card came.
  const yes = { ...log, items: [{ ...log.items[0]!, at: first.at }] };
  const step2 = remember(step1, timeline(demoSamples.empty, [yes], [second]), second.at);

  it("keeps a card and a check-in once shown, with her answer under the card it answers", () => {
    expect(kinds(step1)).toEqual(["checkin", "moment", "checkin"]);
    expect(kinds(step2)).toEqual(["checkin", "moment", "companion", "checkin", "moment"]);
    expect(step2.filter((e) => e.kind === "moment").map((e) => e.text)).toEqual([first.text, second.text]);
    expect(remember(step2, timeline(demoSamples.empty, [yes], [second]), second.at)).toEqual(step2); // the same poll again
  });

  it("takes the log fresh, so an undone or reset line goes", () => {
    expect(kinds(remember(step2, timeline(demoSamples.empty, [], [second]), second.at))).toEqual(["checkin", "moment", "checkin", "moment"]);
  });

  it("forgets what the clock goes back past, and shows nothing until the clock is known", () => {
    expect(remember(step2, [], first.at).map((e) => e.text)).toEqual(["Marc checked in", first.text]);
    expect(remember(step2, [], "2026-11-28T09:00:00")).toEqual([]);
    expect(remember(step1, timeline(demoSamples.here, [], [first]), undefined)).toEqual([]);
  });
});

describe("demo clock helpers", () => {
  it("finds the next step and formats the clock", () => {
    expect(nextStep("2026-11-28T12:00:00")).toBe(steps[0]);
    expect(nextStep(steps[0]!.at)).toBe(steps[1]);
    expect(nextStep("2099-01-01T00:00:00")).toBeNull();
    expect(dayTime("2026-12-02T12:25:00")).toBe("Wednesday 2 December · 12:25");
  });

  it("gives every step a hint for the stage, and Marc never has to tap or scan", () => {
    expect(currentStep("2026-11-28T12:00:00")).toBeNull();
    expect(currentStep(steps[1]!.at)).toBe(steps[1]);
    expect(currentStep("2099-01-01T00:00:00")).toBe(steps.at(-1));
    for (const s of steps) expect(s.hint.length).toBeGreaterThan(10);
    for (const s of steps) expect(s.hint).not.toMatch(/Marc: (?!nothing)/);
  });
});
