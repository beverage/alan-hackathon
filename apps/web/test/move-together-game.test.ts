// The game's pure functions: the Berries quote (docs/decisions/2026-11-28-1212-…) and the week a day falls in.
import { describe, expect, it } from "vitest";
import { advanceStreaks, multiplierNextWeek, quote, rewardFor, shouldNotify, weekOf, type InviteFacts } from "../src/server/move-together-game.ts";

describe("quote", () => {
  it("pays 10 alone", () => {
    expect(quote([])).toEqual({ base: 10, multiplier: 1, amount: 10, formula: "10 for showing up" });
  });
  it("pays 10 × the pair multiplier with one friend, no extra 10", () => {
    expect(quote([{ name: "Marc", multiplier: 1.2 }])).toEqual({ base: 10, multiplier: 1.2, amount: 12, formula: "10 × 1.2 with Marc" });
  });
  it("in a group, pays the highest multiplier among her friends there", () => {
    const q = quote([{ name: "Marc", multiplier: 1.2 }, { name: "Léa", multiplier: 1.3 }]);
    expect(q).toMatchObject({ multiplier: 1.3, amount: 13, formula: "10 × 1.3 with Léa" });
  });
  it("pays nothing beyond the dose", () => {
    expect(quote([{ name: "Marc", multiplier: 1.5 }], true)).toMatchObject({ amount: 0 });
  });
});

describe("weekOf", () => {
  it("runs Monday to Sunday", () => {
    expect(weekOf("2026-12-02")).toEqual({ monday: "2026-11-30", sunday: "2026-12-06" });
    expect(weekOf("2026-11-30")).toEqual({ monday: "2026-11-30", sunday: "2026-12-06" });
    expect(weekOf("2026-12-06")).toEqual({ monday: "2026-11-30", sunday: "2026-12-06" });
  });
});

describe("shouldNotify (spec 3, check 4)", () => {
  const ok: InviteFacts = { bookerShares: true, alreadyBooked: false, restDay: false, easeOff: false, invitedToday: 0, declinedThisWeek: false, pausedWeek: false };
  it("invites a friend when nothing stands in the way", () => expect(shouldNotify(ok)).toBe(true));
  it("not from a booker with sharing off or in incognito", () => expect(shouldNotify({ ...ok, bookerShares: false })).toBe(false));
  it("not when she's already booked on it", () => expect(shouldNotify({ ...ok, alreadyBooked: true })).toBe(false));
  it("not on one of her plan's rest days", () => expect(shouldNotify({ ...ok, restDay: true })).toBe(false));
  it("not while she's easing off", () => expect(shouldNotify({ ...ok, easeOff: true })).toBe(false));
  it("at most one invitation a day", () => expect(shouldNotify({ ...ok, invitedToday: 1 })).toBe(false));
  it("not for an activity she said Not this week to, this week", () => expect(shouldNotify({ ...ok, declinedThisWeek: true })).toBe(false));
  it("not in a week she paused", () => expect(shouldNotify({ ...ok, pausedWeek: true })).toBe(false));
});

describe("rewardFor (spec 4, check 3; companion.md check 5)", () => {
  it("a session alone is a session entry worth 10", () => {
    expect(rewardFor({ kind: "session", friends: [], beyondDose: false })).toMatchObject({ kind: "session", amount: 10 });
  });
  it("Sophie with Marc at ×1.2 is a together entry worth 12", () => {
    const r = rewardFor({ kind: "session", friends: [{ name: "Marc", multiplier: 1.2 }], beyondDose: false });
    expect(r).toMatchObject({ kind: "together", multiplier: 1.2, amount: 12, formula: "10 × 1.2 with Marc" });
  });
  it("the screens' group: 15 + 15 + 12 = 42", () => {
    const sophie = rewardFor({ kind: "session", friends: [{ name: "Marc", multiplier: 1.5 }, { name: "Léa", multiplier: 1.2 }], beyondDose: false });
    const marc = rewardFor({ kind: "session", friends: [{ name: "Sophie", multiplier: 1.5 }], beyondDose: false });
    const lea = rewardFor({ kind: "session", friends: [{ name: "Sophie", multiplier: 1.2 }], beyondDose: false });
    expect(sophie.amount + marc.amount + lea.amount).toBe(42);
  });
  it("nothing beyond the dose, with friends or not", () => {
    expect(rewardFor({ kind: "session", friends: [{ name: "Marc", multiplier: 2 }], beyondDose: true }).amount).toBe(0);
  });
  it("an answer pays a flat 2, whatever it says", () => {
    expect(rewardFor({ kind: "answer" })).toMatchObject({ kind: "answer", amount: 2 });
  });
});

describe("multiplierNextWeek (spec 4, check 4)", () => {
  it("a pair at ×1.5 that meets is shown next week ×1.6", () => expect(multiplierNextWeek(1.5, true)).toBe(1.6));
  it("stops at 2.0", () => expect(multiplierNextWeek(2, true)).toBe(2));
  it("a week without meeting loses nothing", () => expect(multiplierNextWeek(1.5, false)).toBe(1.5));
});

describe("advanceStreaks (spec 4, checks 4 and 5)", () => {
  const W = "2026-11-30"; // the demo week
  it("a pair that never met starts at ×1.0, not paused", () => {
    expect(advanceStreaks([], W)).toEqual({ weeks: 0, multiplier: 1, paused: false, lastWeekMet: null });
  });
  it("two weeks met in a row: ×1.2 this week, its third", () => {
    expect(advanceStreaks(["2026-11-17", "2026-11-25"], W)).toEqual({ weeks: 2, multiplier: 1.2, paused: false, lastWeekMet: "2026-11-23" });
  });
  it("twice in one week counts once", () => {
    expect(advanceStreaks(["2026-11-23", "2026-11-26"], W).weeks).toBe(1);
  });
  it("a week without meeting pauses the pair and loses nothing", () => {
    expect(advanceStreaks(["2026-11-09", "2026-11-16"], W)).toEqual({ weeks: 2, multiplier: 1.2, paused: true, lastWeekMet: "2026-11-16" });
  });
  it("this week's sessions pay the start-of-week multiplier: they count from next week", () => {
    expect(advanceStreaks(["2026-11-23", "2026-12-02"], W).multiplier).toBe(1.1);
    expect(advanceStreaks(["2026-11-23", "2026-12-02"], "2026-12-07").multiplier).toBe(1.2);
  });
  it("stops at ×2.0", () => {
    const weeks = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 7, 31 + 7 * i)).toISOString().slice(0, 10));
    expect(advanceStreaks(weeks, W)).toMatchObject({ weeks: 13, multiplier: 2 });
  });
});
