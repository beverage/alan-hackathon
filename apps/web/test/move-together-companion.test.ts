// companion.md, check 1: moments(member, now) gives at most one moment, none at night (21:00 to 08:00) and none in
// incognito. Plain code only, with a moved clock; no database, no model.
import { describe, expect, it } from "vitest";
import { Moment } from "@base/shared";
import fixture from "@packs/move-together/fixtures/moments.json" with { type: "json" };
import { isQuietHour, moments, type CompanionMember } from "../src/server/move-together-companion.ts";

const open: Moment[] = fixture.flatMap((e) => (e.moment ? [Moment.parse(e.moment)] : []));
const sophie = (over: Partial<CompanionMember> = {}): CompanionMember => ({ id: "sophie", incognito: false, open, ...over });

describe("moments(member, now)", () => {
  it("in the day, gives the moment that is due: the slow start on Wednesday at 12:25", () => {
    expect(moments(sophie(), "2026-12-02T12:25:00")?.id).toBe("mo-sophie-1");
  });

  it("gives at most one moment: the latest due, when several are", () => {
    expect(moments(sophie(), "2026-12-02T13:50:00")?.id).toBe("mo-sophie-3");
    expect(moments(sophie(), "2026-12-02T15:00:00")?.id).toBe("mo-sophie-3");
  });

  it("gives none at night, from 21:00 until 08:00", () => {
    for (const t of ["2026-12-02T21:00:00", "2026-12-02T23:30:00", "2026-12-03T00:00:00", "2026-12-03T07:59:59"]) {
      expect(moments(sophie(), t)).toBeNull();
    }
  });

  it("speaks again from 08:00 and until 20:59", () => {
    const early = sophie({ open: [{ ...open[3]!, at: "2026-12-03T08:00:00" }] });
    expect(moments(early, "2026-12-03T08:00:00")?.id).toBe("mo-sophie-4");
    expect(moments(sophie(), "2026-12-02T20:59:59")?.id).toBe("mo-sophie-3");
  });

  it("gives none in incognito, at a time that would give one", () => {
    expect(moments(sophie({ incognito: true }), "2026-12-02T12:25:00")).toBeNull();
  });

  it("gives none before a moment is due, nor on a later day", () => {
    expect(moments(sophie(), "2026-12-02T12:24:59")).toBeNull();
    expect(moments(sophie(), "2026-12-04T10:00:00")).toBeNull();
  });

  it("ignores another member's moments", () => {
    expect(moments({ id: "marc", incognito: false, open }, "2026-12-02T12:25:00")).toBeNull();
  });

  it("isQuietHour marks 21:00 to 08:00", () => {
    expect([20, 21, 7, 8].map((h) => isQuietHour(`2026-12-02T${String(h).padStart(2, "0")}:00:00`))).toEqual([false, true, true, false]);
  });
});
