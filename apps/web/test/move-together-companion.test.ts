// companion.md, check 1: moments(member, now) gives at most one moment, none at night (21:00 to 08:00), none in
// incognito, and one unprompted message a day. Plain code only, with a moved clock; no database, no model.
import { describe, expect, it } from "vitest";
import { Moment, MomentKind } from "@base/shared";
import fixture from "@packs/move-together/fixtures/moments.json" with { type: "json" };
import { isQuietHour, MOMENT_FORM, moments, type CompanionMember, type DayMoment } from "../src/server/move-together-companion.ts";

const all: Moment[] = fixture.map((e) => Moment.parse(e.moment));
const open = (ms: Moment[]): DayMoment[] => ms.map((moment) => ({ moment, open: true }));
const sophie = (over: Partial<CompanionMember> = {}): CompanionMember => ({ id: "sophie", incognito: false, moments: open(all), ...over });
const at = (m: Moment, t: string, id = `${m.id}-${t}`): Moment => ({ ...m, id, at: t });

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
    const early = sophie({ moments: open([at(all[3]!, "2026-12-03T08:00:00", "mo-early")]) });
    expect(moments(early, "2026-12-03T08:00:00")?.id).toBe("mo-early");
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
    expect(moments({ id: "marc", incognito: false, moments: open(all) }, "2026-12-02T12:25:00")).toBeNull();
  });

  it("stops showing a moment once it is answered", () => {
    const answered = sophie({ moments: all.map((moment) => ({ moment, open: moment.id !== "mo-sophie-1" })) });
    expect(moments(answered, "2026-12-02T12:30:00")).toBeNull();
  });

  it("budget: one unprompted message a day; a second one that day stays silent, even after the first is answered", () => {
    const first = all[0]!; // slow_start, 12:25
    const second = at(all[3]!, "2026-12-02T16:00:00", "mo-second"); // friend_going, same day
    expect(moments(sophie({ moments: open([first, second]) }), "2026-12-02T16:00:00")?.id).toBe("mo-sophie-1");
    const firstAnswered = sophie({ moments: [{ moment: first, open: false }, { moment: second, open: true }] });
    expect(moments(firstAnswered, "2026-12-02T16:00:00")).toBeNull();
    expect(moments(sophie({ moments: open([second]) }), "2026-12-02T16:00:00")?.id).toBe("mo-second");
  });

  it("budget: a follow-up (afterwards, ease off) still shows after the day's unprompted message", () => {
    expect(moments(sophie(), "2026-12-02T13:45:00")?.kind).toBe("afterwards");
    expect(moments(sophie(), "2026-12-02T13:50:00")?.kind).toBe("ease_off");
  });

  it("isQuietHour marks 21:00 to 08:00", () => {
    expect([20, 21, 7, 8].map((h) => isQuietHour(`2026-12-02T${String(h).padStart(2, "0")}:00:00`))).toEqual([false, true, true, false]);
  });
});

describe("MOMENT_FORM", () => {
  it("gives every kind its buttons, and matches the fixtures' cards", () => {
    for (const kind of MomentKind.options) expect(MOMENT_FORM[kind].choices.length).toBeGreaterThan(0);
    for (const m of all) expect([m.id, { choices: m.choices, feeling: m.feeling, words: m.words }]).toEqual([m.id, MOMENT_FORM[m.kind]]);
  });
});
