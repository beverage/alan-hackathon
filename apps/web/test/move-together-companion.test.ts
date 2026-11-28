// moments(member, now) with a moved clock: companion.md check 1, the daily budget, answered moments and backing off
// (section 12); the memory weights. Pure, no database, no model. Then the routes with Postgres.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { CurrentMoment, Moment, type DelegateAction, type MomentKind } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import {
  addHours, choiceEvent, isNight, moments, NO_WEIGHTS, preference, weigh, weightsFrom,
  type CompanionMember, type HerAnswer, type MemoryEvent,
} from "../src/server/move-together-companion.ts";
import fixture from "@packs/move-together/fixtures/moments.json" with { type: "json" };

const due = fixture.map((f) => Moment.parse(f.moment));
const ans = (momentId: string, choice: string, at: string, feeling: number | null = null): HerAnswer => ({ momentId, choice, feeling, at });
const sophie = (incognito = false, answers: HerAnswer[] = []): CompanionMember => ({ id: "sophie", incognito, due, answers });
const at = (wall: string) => moments(sophie(), wall);
/** A made-up moment of hers. A follow-up acts on nothing; anything else is a proposal whose yes books. */
const card = (id: string, kind: MomentKind, wall: string): Moment => {
  const action: DelegateAction | null = kind === "afterwards" ? null : "book";
  return { ...due[0]!, id, kind, at: wall, action };
};
const her = (day: Moment[], answers: HerAnswer[] | null = []): CompanionMember => ({ id: "sophie", incognito: false, due: day, answers });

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
      expect(moments(her([{ ...due[0]!, at: t }]), t)).toBeNull();
    }
    expect(isNight("2026-12-02T20:59:59")).toBe(false);
    expect(isNight("2026-12-03T08:00:00")).toBe(false);
  });

  it("gives none in incognito, at a time it would otherwise speak", () => {
    expect(moments(sophie(true), "2026-12-02T12:25:00")).toBeNull();
  });

  it("never gives another member's moment", () => {
    expect(moments({ id: "marc", incognito: false, due, answers: [] }, "2026-12-02T12:25:00")).toBeNull();
  });
});

describe("moments(member, now): one unprompted a day, none once answered", () => {
  const day = [
    card("u1", "slow_start", "2026-12-02T10:00:00"),
    card("u2", "friend_going", "2026-12-02T16:00:00"),
    card("f1", "afterwards", "2026-12-02T17:00:00"),
    card("u3", "friend_going", "2026-12-03T10:00:00"),
  ];

  it("lets only the first unprompted moment of the day through", () => {
    expect(moments(her(day), "2026-12-02T16:30:00")?.id).toBe("u1");
  });

  it("still lets a follow-up through after the budget is spent", () => {
    expect(moments(her(day), "2026-12-02T17:00:00")?.id).toBe("f1");
  });

  it("gives none once she has answered, and the held-back one does not take its place", () => {
    const yes = [ans("u1", "yes", "2026-12-02T10:05:00")];
    expect(moments(her(day, yes), "2026-12-02T10:05:00")).toBeNull();
    expect(moments(her(day, yes), "2026-12-02T16:30:00")).toBeNull();
  });

  it("gives a new budget the next day", () => {
    const answered = [ans("u1", "yes", "2026-12-02T10:05:00"), ans("f1", "loved_it", "2026-12-02T17:05:00")];
    expect(moments(her(day, answered), "2026-12-03T10:00:00")?.id).toBe("u3");
  });

  it("keeps the demo's Wednesday: the slow start spends the budget, the follow-ups still come", () => {
    const kinds = ["12:25", "13:45", "13:50"].map((t) => at(`2026-12-02T${t}:00`)?.kind);
    expect(kinds).toEqual(["slow_start", "afterwards", "ease_off"]);
    expect(moments(sophie(false, [ans("mo-sophie-2", "loved_it", "2026-12-02T13:45:30")]), "2026-12-02T13:46:00")).toBeNull();
  });
});

describe("moments(member, now): backing off, companion.md section 12", () => {
  const day = [
    card("u1", "slow_start", "2026-12-02T10:00:00"),
    card("f1", "afterwards", "2026-12-02T11:00:00"),
    card("u3", "friend_going", "2026-12-03T10:00:00"),
    card("u4", "friend_going", "2026-12-04T11:00:00"),
  ];

  it("after one 'not this one', nothing new before the next day", () => {
    const no = [ans("u1", "not_this_one", "2026-12-02T10:05:00")];
    expect(moments(her(day, no), "2026-12-02T11:00:00")).toBeNull();
    expect(moments(her(day, no), "2026-12-03T10:00:00")?.id).toBe("u3");
  });

  it("after 'not now', the same moment comes back once, not before three hours", () => {
    const later = [ans("u1", "not_now", "2026-12-02T09:05:00")];
    const early = [card("u1", "slow_start", "2026-12-02T09:00:00")];
    expect(moments(her(early, later), "2026-12-02T12:04:59")).toBeNull();
    expect(moments(her(early, later), "2026-12-02T12:05:00")?.id).toBe("u1");
    const twice = [...later, ans("u1", "not_now", "2026-12-02T12:10:00")];
    expect(moments(her(early, twice), "2026-12-02T16:00:00")).toBeNull();
  });

  it("after 'not feeling well', only follow-ups for two days", () => {
    const unwell = [ans("u1", "not_feeling_well", "2026-12-02T10:05:00")];
    expect(moments(her(day, unwell), "2026-12-02T11:00:00")?.id).toBe("f1");
    expect(moments(her(day, unwell), "2026-12-03T10:00:00")).toBeNull();
    expect(moments(her(day, unwell), "2026-12-04T11:00:00")?.id).toBe("u4");
  });

  it("a feeling of 4 or lower eases off the same way, and 5 does not", () => {
    expect(moments(her(day, [ans("u1", "fine", "2026-12-02T10:05:00", 4)]), "2026-12-03T10:00:00")).toBeNull();
    expect(moments(her(day, [ans("u1", "fine", "2026-12-02T10:05:00", 5)]), "2026-12-03T10:00:00")?.id).toBe("u3");
  });

  const week = [
    card("p1", "slow_start", "2026-12-02T10:00:00"),
    card("p2", "friend_going", "2026-12-03T10:00:00"),
    card("p3", "friend_going", "2026-12-04T10:00:00"),
    card("p4", "friend_going", "2026-12-10T10:00:00"),
    card("p5", "friend_going", "2026-12-11T10:00:00"),
  ];

  it("after two ignored proposals in a row, silent for seven days", () => {
    expect(moments(her(week), "2026-12-03T10:00:00")?.id).toBe("p2");
    expect(moments(her(week), "2026-12-04T10:00:00")).toBeNull();
    expect(moments(her(week), "2026-12-10T10:00:00")).toBeNull();
    expect(moments(her(week), "2026-12-11T10:00:00")?.id).toBe("p5");
  });

  it("an answer in between breaks the run, and a stub run without her history never counts ignores", () => {
    expect(moments(her(week, [ans("p1", "yes", "2026-12-02T10:05:00")]), "2026-12-04T10:00:00")?.id).toBe("p3");
    expect(moments(her(week, null), "2026-12-04T10:00:00")?.id).toBe("p3");
  });

  it("adds hours on the wall clock, across midnight", () => {
    expect(addHours("2026-12-02T22:30:00", 3)).toBe("2026-12-03T01:30:00");
  });
});

describe("memory weights: plain code over accepting, declining, attending and not showing up", () => {
  const pilates: MemoryEvent = { kind: "accepted", activity: "pilates", start: "12:30", friendId: "marc" };

  it("moves the activity, the hour and the friend of the event", () => {
    const w = weigh(NO_WEIGHTS, pilates);
    expect(w).toEqual({ activity: { pilates: 0.2 }, hour: { "12": 0.2 }, friend: { marc: 0.2 } });
    expect(preference(w, { activity: "pilates", start: "12:00", friendId: "marc" })).toBe(0.6);
    expect(preference(w, { activity: "swim", start: "17:00", friendId: null })).toBe(0);
  });

  it("lowers a declined option, and a no-show only a little", () => {
    const w = weightsFrom([{ ...pilates, kind: "declined" }, { ...pilates, kind: "no_show", activity: "swim" }]);
    expect(w.activity).toEqual({ pilates: -0.3, swim: -0.1 });
    expect(w.hour).toEqual({ "12": -0.4 });
  });

  it("leaves the friend table alone for a session alone", () => {
    expect(weigh(NO_WEIGHTS, { ...pilates, friendId: null }).friend).toEqual({});
  });

  it("stays between -1 and 1 however many events", () => {
    const up = weightsFrom(Array.from({ length: 10 }, () => ({ ...pilates, kind: "attended" as const })));
    const down = weightsFrom(Array.from({ length: 10 }, () => ({ ...pilates, kind: "declined" as const })));
    expect(up.activity.pilates).toBe(1);
    expect(down.friend.marc).toBe(-1);
  });

  it("does not change the weights it was given", () => {
    const before = weigh(NO_WEIGHTS, pilates);
    weigh(before, { ...pilates, kind: "declined" });
    expect(before.activity.pilates).toBe(0.2);
    expect(NO_WEIGHTS).toEqual({ activity: {}, hour: {}, friend: {} });
  });

  it("reads a yes as accepted, 'not this one' as declined, and 'not now' as nothing", () => {
    expect([choiceEvent("yes"), choiceEvent("not_this_one"), choiceEvent("not_now"), choiceEvent("loved_it")])
      .toEqual(["accepted", "declined", null, null]);
  });
});

// The routes with a real Postgres (TEST_DATABASE_URL): incognito from her member row, her answers from the private store.
const url = process.env.TEST_DATABASE_URL;
const schema = `t_moment_${process.pid}`;

describe.skipIf(!url)("GET members/[id]/moment with a database", () => {
  const admin = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const params = { params: Promise.resolve({ id: "sophie" }) };
  const get = async (t: string) => {
    setNow(t);
    const { GET } = await import("../app/api/members/[id]/moment/route.ts");
    return CurrentMoment.parse(await (await GET(new Request("http://t"), params)).json());
  };
  const answer = async (t: string, body: unknown) => {
    setNow(t);
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    return POST(new Request("http://t", { method: "POST", body: JSON.stringify(body) }), params);
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(admin, schema);
    await seed(admin);
  });
  afterAll(async () => {
    setNow(null);
    await admin.unsafe(`drop schema if exists "${schema}" cascade`);
    await admin.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("gives the slow start with incognito off, and nothing once she switches it on", async () => {
    await admin`update member set incognito = false where id = 'sophie'`;
    expect((await get("2026-12-02T12:25:00")).moment?.kind).toBe("slow_start");
    await admin`update member set incognito = true where id = 'sophie'`;
    expect((await get("2026-12-02T12:25:00")).moment).toBeNull();
    await admin`update member set incognito = false where id = 'sophie'`;
  });

  it("after 'not this one', stops showing it and says nothing new before the next day", async () => {
    expect((await answer("2026-12-02T12:27:00", { momentId: "mo-sophie-1", choice: "not_this_one" })).status).toBe(201);
    expect(await admin`select moment_id, choice from private_answer where member_id = 'sophie'`)
      .toEqual([{ moment_id: "mo-sophie-1", choice: "not_this_one" }]);
    expect((await get("2026-12-02T12:30:00")).moment).toBeNull();
    expect((await get("2026-12-02T13:45:00")).moment).toBeNull();
    expect((await get("2026-12-03T09:00:00")).moment?.kind).toBe("friend_going");
  });

  it("keeps every answer as she gave it, one row each", async () => {
    await answer("2026-12-02T12:40:00", { momentId: "mo-sophie-1", choice: "not_now" });
    expect(await admin`select choice from private_answer where moment_id = 'mo-sophie-1' order by at`)
      .toEqual([{ choice: "not_this_one" }, { choice: "not_now" }]);
  });
});
