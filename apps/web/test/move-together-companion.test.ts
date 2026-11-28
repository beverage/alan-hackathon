// moments(member, now) with a moved clock: companion.md check 1. Pure, no database, no model.
import { describe, expect, it } from "vitest";
import { Moment } from "@base/shared";
import { isNight, moments, type CompanionMember } from "../src/server/move-together-companion.ts";
import fixture from "@packs/move-together/fixtures/moments.json" with { type: "json" };

const due = fixture.map((f) => Moment.parse(f.moment));
const sophie = (incognito = false): CompanionMember => ({ id: "sophie", incognito, due });
const at = (wall: string) => moments(sophie(), wall);

describe("moments(member, now): check 1 of companion.md", () => {
  it("gives one moment in the day: the slow start at 12:25 on the demo Wednesday", () => {
    const m = at("2026-12-02T12:25:00");
    expect(m?.id).toBe("mo-sophie-1");
    expect(m?.kind).toBe("slow_start");
  });

  it("gives only the latest when several have come, and the next one once the clock moves on", () => {
    expect(at("2026-12-02T13:45:00")?.id).toBe("mo-sophie-2");
    expect(at("2026-12-02T13:50:00")?.at).toBe("2026-12-02T13:50:00");
  });

  it("gives none before her first moment of the day, and none carried over from an earlier day", () => {
    expect(at("2026-12-02T12:24:59")).toBeNull();
    expect(at("2026-12-01T12:00:00")).toBeNull();
  });

  it("gives none at night, from 21:00 until 08:00", () => {
    for (const t of ["2026-12-02T21:00:00", "2026-12-02T23:30:00", "2026-12-03T00:00:00", "2026-12-03T07:59:59"]) {
      expect(moments({ id: "sophie", incognito: false, due: [{ ...due[0]!, at: t }] }, t)).toBeNull();
    }
    expect(isNight("2026-12-02T20:59:59")).toBe(false);
    expect(isNight("2026-12-03T08:00:00")).toBe(false);
  });

  it("gives none in incognito, at a time it would otherwise speak", () => {
    expect(moments(sophie(true), "2026-12-02T12:25:00")).toBeNull();
  });

  it("never gives another member's moment", () => {
    expect(moments({ id: "marc", incognito: false, due }, "2026-12-02T12:25:00")).toBeNull();
  });
});
