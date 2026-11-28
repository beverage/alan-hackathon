// The wording helpers the Move Together screens share (logic only; screens are checked on the phone).
import { describe, expect, it } from "vitest";
import { clock, friendCode, friendLink, longDate, names, price, sessionIdFor, stickerPattern } from "../src/lib/move-together.ts";

describe("move together wording", () => {
  it("names the demo day in full", () => {
    expect(longDate("2026-12-02T12:25:00")).toBe("Wednesday 2 December");
    expect(longDate("2026-11-28")).toBe("Saturday 28 November");
  });
  it("reads the wall clock", () => expect(clock("2026-12-02T12:27:00")).toBe("12:27"));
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

describe("the club sticker's link", () => {
  it("finds the pattern in a full link or a bare path", () => {
    expect(stickerPattern("https://example.test/c/c08-s2")).toBe("c08-s2");
    expect(stickerPattern("/c/c08-s2")).toBe("c08-s2");
    expect(stickerPattern("https://example.test/c/c08-s2/?from=qr")).toBe("c08-s2");
  });
  it("ignores any other code", () => {
    expect(stickerPattern("https://example.test/notes/12")).toBeNull();
    expect(stickerPattern("hello")).toBeNull();
    expect(stickerPattern("https://example.test/c/")).toBeNull();
  });
  it("names the session of the day", () => expect(sessionIdFor("c08-s2", "2026-12-02T12:25:00")).toBe("c08-s2@2026-12-02"));
});

describe("a friend's QR link", () => {
  it("carries the code and reads it back", () => {
    expect(friendLink("https://example.test/", "482193")).toBe("https://example.test/f/482193");
    expect(friendCode(friendLink("https://example.test", "482193"))).toBe("482193");
    expect(friendCode(friendLink("", "482193"))).toBe("482193");
  });
  it("ignores stickers and codes that aren't six digits", () => {
    expect(friendCode("https://example.test/c/c08-s2")).toBeNull();
    expect(friendCode("https://example.test/f/48219")).toBeNull();
    expect(stickerPattern("https://example.test/f/482193")).toBeNull();
  });
});
