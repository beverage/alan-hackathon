import { expect, it } from "vitest";
import { keyboardOverlap } from "../src/lib/keyboard-overlap.ts";

it("moves a sheet composer only by the area still behind the keyboard", () => {
  expect(keyboardOverlap(360, 480, 550)).toBe(290);
  expect(keyboardOverlap(80, 470, 550)).toBe(0);
  expect(keyboardOverlap(80, 440, 550)).toBe(0);
  expect(keyboardOverlap(360, 140, 350)).toBe(140);
});
