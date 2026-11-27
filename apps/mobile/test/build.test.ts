// App layer test (logic only; screens are checked on the phone).
import { describe, expect, it } from "vitest";
import { buildLabel } from "../src/lib/build.ts";

describe("build label", () => {
  const base = { variant: "demo", commit: "abc1234", channel: "demo", createdAt: null };
  it("says embedded when the phone runs the code it was built with", () => {
    expect(buildLabel({ ...base, updateId: null, isEmbeddedLaunch: true })).toBe("demo · abc1234 · embedded (demo)");
  });
  it("names the over-the-air update the phone runs", () => {
    const label = buildLabel({ ...base, updateId: "0f9e8d7c-aaaa", isEmbeddedLaunch: false, createdAt: new Date("2026-11-28T16:00:00Z") });
    expect(label).toBe("demo · abc1234 · update 0f9e8d7c (demo) · 2026-11-28 16:00Z");
  });
});
