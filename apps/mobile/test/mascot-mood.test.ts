import { describe, expect, it } from "vitest";
import { companionMood } from "../src/lib/mascot-mood.ts";

describe("the mascot's look in the companion", () => {
  it("follows the moment", () => {
    expect(companionMood("afterwards", "carry_on")).toBe("tired");
    expect(companionMood("dose_reached", "carry_on")).toBe("resting");
    expect(companionMood("welcome_back", "carry_on")).toBe("happy");
    for (const k of ["slow_start", "friend_going", "week_at_risk"] as const) expect(companionMood(k, "carry_on")).toBe("sporty");
    for (const k of ["tomorrow", "two_declines", "standing_offer"] as const) expect(companionMood(k, "carry_on")).toBe("idle");
    expect(companionMood(null, null)).toBe("idle");
  });
  it("is calm when the answer carries the doctor line or says to ease off", () => {
    expect(companionMood("welcome_back", "see_doctor")).toBe("calm");
    expect(companionMood("slow_start", "ease_off")).toBe("calm");
    expect(companionMood(null, "see_doctor")).toBe("calm");
  });
});
