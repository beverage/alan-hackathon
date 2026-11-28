// The wording helpers the Move Together screens share (logic only; screens are checked on the phone).
import { describe, expect, it } from "vitest";
import { blend, clock, friendCode, friendLink, longDate, names, price } from "../src/lib/move-together.ts";

describe("move together wording", () => {
  it("names the demo day in full", () => {
    expect(longDate("2026-12-02T12:25:00")).toBe("Wednesday 2 December");
    expect(longDate("2026-11-28")).toBe("Saturday 28 November");
  });
  it("reads the wall clock", () => expect(clock("2026-12-02T12:27:00")).toBe("12:27"));
  it("mixes two fields like overlapping inks", () => {
    expect(blend("#ffffff", "#f6b98a")).toBe("#f6b98a");
    expect(blend("#BFD9C4", "#F6B98A")).toBe("#b89d6a");
    expect(blend("#000000", "#C9B8EE")).toBe("#000000");
  });
  it("joins names the way a person would", () => {
    expect(names([])).toBe("");
    expect(names(["Marc"])).toBe("Marc");
    expect(names(["Marc", "Léa"])).toBe("Marc and Léa");
    expect(names(["Marc", "Léa", "Tom"])).toBe("Marc, Léa and Tom");
  });
  it("says Free rather than 0 €", () => {
    expect(price(0)).toBe("Free");
    expect(price(12)).toBe("12 €");
  });
});

describe("a friend's QR link", () => {
  it("carries the code and reads it back", () => {
    expect(friendLink("team4kthisrepo", "482193")).toBe("team4kthisrepo://f/482193");
    expect(friendCode(friendLink("team4kthisrepo", "482193"))).toBe("482193");
    // A phone still on the build before this one shows a web address: the scanner reads that too.
    expect(friendCode("https://example.test/f/482193")).toBe("482193");
  });
  it("ignores other links and codes that aren't six digits", () => {
    expect(friendCode("https://example.test/c/c08-s2")).toBeNull();
    expect(friendCode("https://example.test/f/48219")).toBeNull();
  });
});
