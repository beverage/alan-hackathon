// The game's pure functions: the Berries quote (docs/decisions/2026-11-28-1212-…) and the week a day falls in.
import { describe, expect, it } from "vitest";
import { quote, weekOf } from "../src/server/move-together-game.ts";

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
