// The game's pure functions: the Berries quote (docs/decisions/2026-11-28-1212-…) and the week a day falls in.
import { describe, expect, it } from "vitest";
import { quote, shouldNotify, weekOf, type InviteFacts } from "../src/server/move-together-game.ts";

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
  const ok: InviteFacts = { bookerShares: true, alreadyBooked: false, restDay: false, easeOff: false, invitedToday: 0, declinedThisWeek: false };
  it("invites a friend when nothing stands in the way", () => expect(shouldNotify(ok)).toBe(true));
  it("not from a booker with sharing off or in incognito", () => expect(shouldNotify({ ...ok, bookerShares: false })).toBe(false));
  it("not when she's already booked on it", () => expect(shouldNotify({ ...ok, alreadyBooked: true })).toBe(false));
  it("not on one of her plan's rest days", () => expect(shouldNotify({ ...ok, restDay: true })).toBe(false));
  it("not while she's easing off", () => expect(shouldNotify({ ...ok, easeOff: true })).toBe(false));
  it("at most one invitation a day", () => expect(shouldNotify({ ...ok, invitedToday: 1 })).toBe(false));
  it("not for an activity she said Not this week to, this week", () => expect(shouldNotify({ ...ok, declinedThisWeek: true })).toBe(false));
});
