// The QR view draws one block per dark run; runs() must cover exactly the dark modules.
import { describe, expect, it } from "vitest";
import { encode } from "uqr";
import { runs } from "../src/lib/qr-runs.ts";

describe("QR runs", () => {
  it("finds each dark run", () => {
    expect(runs([false, true, true, false, true])).toEqual([[1, 2], [4, 1]]);
    expect(runs([true, true])).toEqual([[0, 2]]);
    expect(runs([false, false])).toEqual([]);
  });
  it("redraws a real code module for module", () => {
    for (const row of encode("https://example.test/f/482193", { border: 2 }).data) {
      const back = row.map(() => false);
      for (const [x, n] of runs(row)) for (let i = x; i < x + n; i++) back[i] = true;
      expect(back).toEqual(row);
    }
  });
});
