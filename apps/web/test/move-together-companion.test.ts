// moments(member, now) with a moved clock: companion.md check 1, the daily budget, answered moments and backing off
// (section 12). Pure, no database, no model. Then the routes with Postgres. The memory weights are tested with
// move-together-memory.ts.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { CurrentMoment, Moment, type DelegateAction, type MomentKind } from "@base/shared";
import { seedMomentFixtures } from "../../../packs/move-together/seed.ts";
import { migrate, seed } from "../../../db/run.ts";
import {
  incognitoSpans, isNight, moments, whyCard, type CompanionMember, type DueMoment, type HerAnswer,
} from "../src/server/move-together-companion.ts";
import type { Weights } from "../src/server/move-together-memory.ts";
import { clearPrivate } from "../src/server/move-together-private.ts";
import fixture from "@packs/move-together/fixtures/moments.json" with { type: "json" };

const due = fixture.map((f) => Moment.parse(f.moment));
const ans = (momentId: string, choice: string, at: string, feeling: number | null = null): HerAnswer => ({ momentId, choice, feeling, at });
const sophie = (incognito = false, answers: HerAnswer[] = []): CompanionMember => ({ id: "sophie", incognito, due, answers });
const at = (wall: string) => moments(sophie(), wall);
/** A made-up moment of hers. A follow-up acts on nothing; anything else is a proposal whose yes books. */
const card = (id: string, kind: MomentKind, wall: string): Moment => {
  const action: DelegateAction | null = kind === "afterwards" ? null : "book";
  const future = new Date(Date.parse(wall + "Z") + 86400000).toISOString().slice(0, 10);
  return { ...due[0]!, id, kind, at: wall, action, session: { ...due[0]!.session!, date: future } };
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

  it("drops an unaccepted offer at the session start, including a later repeat", () => {
    const offer = due[0]!;
    const later = [ans(offer.id, "not_now", "2026-12-02T12:26:00")];
    expect(moments(her([offer]), "2026-12-02T12:29:59")?.id).toBe(offer.id);
    expect(moments(her([offer]), "2026-12-02T12:30:00")).toBeNull();
    expect(moments(her([offer], later), "2026-12-02T15:26:00")).toBeNull();
    expect(moments(her([due[1]!]), due[1]!.at)?.kind).toBe("afterwards");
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

describe("moments(member, now): backing off through backOff(), companion.md section 12", () => {
  const day = [
    card("u1", "slow_start", "2026-12-02T10:00:00"),
    card("f1", "afterwards", "2026-12-02T11:00:00"),
    card("u3", "friend_going", "2026-12-03T10:00:00"),
    card("u4", "friend_going", "2026-12-04T11:00:00"),
  ];

  it("after one 'not this one', no new proposal before the next day; a follow-up still comes", () => {
    const no = [ans("u1", "not_this_one", "2026-12-02T10:05:00")];
    const withLater = [...day, card("u2", "week_at_risk", "2026-12-02T15:00:00")];
    expect(moments(her(withLater, no), "2026-12-02T10:30:00")).toBeNull();
    expect(moments(her(day, no), "2026-12-02T11:00:00")?.id).toBe("f1");
    expect(moments(her(withLater, [...no, ans("f1", "fine", "2026-12-02T11:05:00")]), "2026-12-02T15:00:00")).toBeNull();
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

  it("'not now' comes back even when another card was shown and answered since", () => {
    const morning = [card("u1", "slow_start", "2026-12-02T09:00:00"), card("f1", "afterwards", "2026-12-02T11:00:00")];
    const answers = [ans("u1", "not_now", "2026-12-02T09:05:00"), ans("f1", "fine", "2026-12-02T11:05:00")];
    expect(moments(her(morning, answers), "2026-12-02T11:30:00")).toBeNull();
    expect(moments(her(morning, answers), "2026-12-02T12:05:00")?.id).toBe("u1");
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
    card("p4", "friend_going", "2026-12-10T09:00:00"),
    card("p5", "friend_going", "2026-12-10T10:00:00"),
  ];

  it("after two proposals left unanswered past their day, silent for seven days from the second", () => {
    expect(moments(her(week), "2026-12-03T10:00:00")?.id).toBe("p2"); // p1 ignored: only one
    expect(moments(her(week), "2026-12-04T10:00:00")).toBeNull(); // p1 and p2 ignored
    expect(moments(her(week), "2026-12-10T09:00:00")).toBeNull();
    expect(moments(her(week), "2026-12-10T10:00:00")?.id).toBe("p5");
  });

  it("an answer in between breaks the run, and a stub run without her history never counts ignores", () => {
    expect(moments(her(week, [ans("p1", "yes", "2026-12-02T10:05:00")]), "2026-12-04T10:00:00")?.id).toBe("p3");
    expect(moments(her(week, null), "2026-12-04T10:00:00")?.id).toBe("p3");
  });

  it("cards that came while she was in incognito were never shown, so they are not ignored", () => {
    const away = { ...her(week), incognitoSpans: [{ from: "2026-12-02T08:00:00", until: "2026-12-04T09:00:00" }] };
    expect(moments(away, "2026-12-04T10:00:00")?.id).toBe("p3"); // p1 and p2 came while incognito was on
    expect(moments({ ...away, incognitoSpans: [{ from: "2026-12-02T08:00:00", until: null }] }, "2026-12-04T10:00:00")).toBeNull();
  });

  it("a card that is not a proposal, left unanswered, is never counted as ignored", () => {
    const quiet = [card("f1", "afterwards", "2026-12-02T11:00:00"), card("f2", "afterwards", "2026-12-03T11:00:00"), ...week.slice(2)];
    expect(moments(her(quiet), "2026-12-04T10:00:00")?.id).toBe("p3");
  });
});

describe("moments(member, now): memory's say over friend_going, companion.md section 13", () => {
  // Thursday's card of the demo: Léa is going, at 10:00.
  const thursday = { ...due.find((m) => m.kind === "friend_going")!, friendId: "lea" };
  const t = thursday.at;
  const w = (friend: Record<string, number>, hour: Record<string, number> = {}): Weights => ({ activity: {}, hour, friend });
  const withMemory = (weights: Weights | null, m: DueMoment = thursday): CompanionMember =>
    ({ id: "sophie", incognito: false, due: [m], answers: [], weights });

  it("lets it through for a friend at 0 or above, and for no memory at all", () => {
    expect(thursday.session?.start).toBe("10:00");
    expect(moments(withMemory(w({ lea: 0 })), t)?.id).toBe(thursday.id);
    expect(moments(withMemory(w({ lea: 0.4 })), t)?.id).toBe(thursday.id);
    expect(moments(withMemory(null), t)?.id).toBe(thursday.id);
  });

  it("keeps it out for a friend below 0", () => {
    expect(moments(withMemory(w({ lea: -0.1 })), t)).toBeNull();
  });

  it("keeps it out for an hour at -0.5 or lower, and not above", () => {
    expect(moments(withMemory(w({}, { "10:00": -0.5 })), t)).toBeNull();
    expect(moments(withMemory(w({}, { "10:00": -0.4 })), t)?.id).toBe(thursday.id);
    expect(moments(withMemory(w({}, { "12:30": -1 })), t)?.id).toBe(thursday.id);
  });

  it("looks only at friend_going: the slow start with a friend she goes with less still comes", () => {
    const slow = { ...due[0]!, friendId: "marc" };
    expect(moments(withMemory(w({ marc: -0.6 }, { [slow.session!.start]: -1 }), slow), slow.at)?.kind).toBe("slow_start");
  });

  it("a card memory keeps out is not shown, so it neither spends the budget nor counts as ignored", () => {
    const later = { ...thursday, id: "later", kind: "week_at_risk" as const, at: "2026-12-03T11:00:00", friendId: null };
    const member: CompanionMember = { id: "sophie", incognito: false, due: [thursday, later], answers: [], weights: w({ lea: -0.2 }) };
    expect(moments(member, "2026-12-03T11:00:00")?.id).toBe("later");
  });
});

describe("whyCard(member, at): asks why once, after two declines of the same activity or hour (section 12)", () => {
  // Both Pilates at 12:30, a day apart: the second comes once "not this one" has stopped holding proposals back.
  const two = [card("d1", "slow_start", "2026-12-02T10:00:00"), card("d2", "friend_going", "2026-12-03T10:00:00")];
  const no = [ans("d1", "not_this_one", "2026-12-02T10:05:00"), ans("d2", "not_this_one", "2026-12-03T10:05:00")];
  const t = "2026-12-03T10:05:00";

  it("asks after the second decline, about the activity, with the declined session and three fixed choices", () => {
    const why = whyCard(her(two, no), t);
    expect(why && Moment.parse(why)).toMatchObject({
      id: "why-sophie-activity-pilates", kind: "two_declines", at: t, action: null, friendName: null,
      text: "You've passed on Pilates twice. Can I ask why?",
      choices: [{ id: "not_for_me", label: "Not for me" }, { id: "bad_time", label: "Bad time" }, { id: "not_feeling_well", label: "Not feeling well" }],
    });
    expect(why?.session).toEqual(two[1]!.session);
  });

  it("does not ask after one decline, nor in incognito, nor without her history", () => {
    expect(whyCard(her(two, no.slice(0, 1)), t)).toBeNull();
    expect(whyCard({ ...her(two, no), incognito: true }, t)).toBeNull();
    expect(whyCard(her(two, null), t)).toBeNull();
  });

  it("asks about the hour when she passed on two activities at the same hour", () => {
    const walk = { ...two[1]!, session: { ...two[1]!.session!, activity: "Walking" } };
    const why = whyCard(her([two[0]!, walk], no), t);
    expect([why?.id, why?.text]).toEqual(["why-sophie-hour-12-30", "You've passed on 12:30 twice. Can I ask why?"]);
  });

  it("shows at once, though new proposals wait for the next day after a decline", () => {
    const why = whyCard(her(two, no), t)!;
    expect(moments(her([...two, why], no), t)?.id).toBe(why.id);
  });

  it("asks once: with the card shown and answered, it is not raised again", () => {
    const why = whyCard(her(two, no), t)!;
    expect(whyCard(her([...two, why], [...no, ans(why.id, "bad_time", "2026-12-03T10:06:00")]), "2026-12-03T10:07:00")).toBeNull();
  });

  it("is not raised when it couldn't be seen (at night, in incognito, in silence), so a later decline asks", () => {
    const night = [two[0]!, card("d2", "friend_going", "2026-12-03T20:30:00")];
    const late = [no[0]!, ans("d2", "not_this_one", "2026-12-03T21:00:05")];
    expect(whyCard(her(night, late), "2026-12-03T21:00:05")).toBeNull();
    expect(whyCard({ ...her(two, no), incognitoSpans: [{ from: "2026-12-03T10:04:00", until: null }] }, t)).toBeNull();
    const d3 = card("d3", "friend_going", "2026-12-04T10:00:00");
    const after = [...late, ans("d3", "not_this_one", "2026-12-04T10:05:00")];
    expect(whyCard(her([...night, d3], after), "2026-12-04T10:05:00")?.id).toBe("why-sophie-activity-pilates");
  });

  it("counts as asked for its own subject only: an hour card carrying Walking still lets her be asked about Walking", () => {
    const walking = (id: string, at: string, start: string) => {
      const c = card(id, "friend_going", at);
      return { ...c, session: { ...c.session!, activity: "Walking", start } };
    };
    const d2 = walking("d2", "2026-12-03T10:00:00", "12:30");
    const hourCard = whyCard(her([two[0]!, d2], no), t)!;
    expect(hourCard.id).toBe("why-sophie-hour-12-30");
    expect(hourCard.session?.activity).toBe("Walking");
    const w3 = walking("w3", "2026-12-04T10:00:00", "17:00");
    const answers = [...no, ans(hourCard.id, "bad_time", "2026-12-03T10:06:00"), ans("w3", "not_this_one", "2026-12-04T10:05:00")];
    expect(whyCard(her([two[0]!, d2, hourCard, w3], answers), "2026-12-04T10:05:00")?.id).toBe("why-sophie-activity-walking");
  });
});

describe("incognitoSpans(log): when incognito was on, from the switch's log of changes", () => {
  it("opens a span on 'on' and closes it on the next 'off'", () => {
    expect(incognitoSpans([{ at: "2026-12-02T08:30:00", incognito: true }, { at: "2026-12-04T12:00:00", incognito: false }]))
      .toEqual([{ from: "2026-12-02T08:30:00", until: "2026-12-04T12:00:00" }]);
    expect(incognitoSpans([{ at: "2026-12-02T08:30:00", incognito: true }])).toEqual([{ from: "2026-12-02T08:30:00", until: null }]);
  });

  it("reads a first 'off' with nothing open as on from before the log began", () => {
    expect(incognitoSpans([{ at: "2026-12-04T12:00:00", incognito: false }])).toEqual([{ from: "", until: "2026-12-04T12:00:00" }]);
    const her = { id: "sophie", incognito: false, due: [card("p1", "slow_start", "2026-12-02T10:00:00"), card("p2", "friend_going", "2026-12-03T10:00:00"), card("p3", "friend_going", "2026-12-05T10:00:00")], answers: [] };
    expect(moments({ ...her, incognitoSpans: incognitoSpans([{ at: "2026-12-04T12:00:00", incognito: false }]) }, "2026-12-05T10:00:00")?.id).toBe("p3");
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
    await seedMomentFixtures(admin, true);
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

  it("a stale yes cannot book or swap when either session has started", async () => {
    const before = await admin`select id from booking order by id`;
    expect((await answer("2026-12-02T12:30:00", { momentId: "mo-sophie-1", choice: "yes" })).status).toBe(409);
    expect((await answer("2026-12-03T14:30:00", { momentId: "mo-sophie-3", choice: "yes" })).status).toBe(409);
    expect(await admin`select id from booking order by id`).toEqual(before);
  });

  it.each(["sophie", "marc"])("suppresses a shared card when %s pauses after generation", async memberId => {
    expect((await get("2026-12-02T12:25:00")).moment?.kind).toBe("slow_start");
    await admin`insert into pause (member_id, week, set_by) values (${memberId}, '2026-11-30', 'member')`;
    try {
      expect((await get("2026-12-02T12:25:05")).moment).toBeNull();
      expect((await answer("2026-12-02T12:25:06", { momentId: "mo-sophie-1", choice: "yes" })).status).toBe(409);
      expect((await get("2026-12-02T13:45:00")).moment?.kind).toBe("afterwards");
    } finally {
      await admin`delete from pause where member_id = ${memberId} and week = '2026-11-30'`;
    }
  });

  it("after 'not this one', stops showing it; follow-ups still come, and the next proposal the day after", async () => {
    expect((await answer("2026-12-02T12:27:00", { momentId: "mo-sophie-1", choice: "not_this_one" })).status).toBe(201);
    expect(await admin`select moment_id, choice from private_answer where member_id = 'sophie' and source = 'app'`)
      .toEqual([{ moment_id: "mo-sophie-1", choice: "not_this_one" }]);
    expect((await get("2026-12-02T12:30:00")).moment).toBeNull();
    expect((await get("2026-12-02T13:45:00")).moment?.kind).toBe("afterwards");
    expect((await get("2026-12-03T09:00:00")).moment?.kind).toBe("friend_going");
  });

  it("keeps every answer as she gave it, one row each", async () => {
    await answer("2026-12-02T12:40:00", { momentId: "mo-sophie-1", choice: "not_now" });
    expect(await admin`select choice from private_answer where moment_id = 'mo-sophie-1' order by at`)
      .toEqual([{ choice: "not_this_one" }, { choice: "not_now" }]);
  });

  it("keeps Thursday's friend_going out while she goes with Léa less, and lets it back once that line is gone", async () => {
    expect((await get("2026-12-03T09:00:00")).moment?.kind).toBe("friend_going");
    await admin`insert into private_memory (id, member_id, kind, key, text, weight, at)
      values ('mem-test-lea', 'sophie', 'friend', 'lea', '', -0.3, '2026-12-02T18:00:00')`;
    expect((await get("2026-12-03T09:00:00")).moment).toBeNull();
    expect((await get("2026-12-02T17:00:00")).moment?.kind).toBe("ease_off"); // memory only judges friend_going
    await admin`delete from private_memory where id = 'mem-test-lea'`;
    expect((await get("2026-12-03T09:00:00")).moment?.kind).toBe("friend_going");
  });

  it("after a second 'not this one' on Pilates, asks why once, and 'bad time' keeps that hour out", async () => {
    // mo-sophie-1 (Pilates, 12:30) was declined above; mo-sophie-3 offers Friday's Pilates at 17:00.
    expect((await answer("2026-12-02T13:51:00", { momentId: "mo-sophie-3", choice: "not_this_one" })).status).toBe(201);
    const why = (await get("2026-12-02T13:52:00")).moment;
    expect([why?.kind, why?.text, why?.session?.start]).toEqual(["two_declines", "You've passed on Pilates twice. Can I ask why?", "17:00"]);
    expect(why?.choices.map((c) => c.id)).toEqual(["not_for_me", "bad_time", "not_feeling_well"]);
    expect((await answer("2026-12-02T13:53:00", { momentId: why!.id, choice: "bad_time" })).status).toBe(201);
    expect(await admin`select key, weight::float8 as w from private_memory where member_id = 'sophie' and kind = 'hour'`)
      .toContainEqual({ key: "17:00", w: -0.5 });
    expect((await get("2026-12-02T13:54:00")).moment).toBeNull();
    expect(await admin`select count(*)::int as n from private_moment where kind = 'two_declines'`).toEqual([{ n: 1 }]);
  });

  it("cards that came while incognito was on don't count as ignored once she switches it off", async () => {
    await clearPrivate(admin);
    const sharing = async (t: string, incognito: boolean) => {
      setNow(t);
      const { PATCH } = await import("../app/api/members/[id]/sharing/route.ts");
      const req = new Request("http://t", { method: "PATCH", body: JSON.stringify({ incognito }) });
      expect((await PATCH(req, params)).status).toBe(200);
    };
    // On from Wednesday morning to Friday noon: Wednesday's and Thursday's proposals came while it was on.
    await sharing("2026-12-02T08:30:00", true);
    expect((await get("2026-12-03T09:00:00")).moment).toBeNull();
    await sharing("2026-12-04T12:00:00", false);
    expect(await admin`select at, incognito from incognito_switch where member_id = 'sophie' order by at`)
      .toEqual([{ at: "2026-12-02T08:30:00", incognito: true }, { at: "2026-12-04T12:00:00", incognito: false }]);
    // Without the log, slow_start and ease_off would be two ignored proposals: silent until 9 December, 13:50.
    expect((await get("2026-12-08T09:00:00")).moment?.kind).toBe("standing_offer");
  });

  it("the demo reset clears the incognito log, so a span left open hides nothing on the next run", async () => {
    const { PATCH } = await import("../app/api/members/[id]/sharing/route.ts");
    setNow("2026-12-09T10:00:00"); // step 8 turns incognito on, and the demo ends there
    await PATCH(new Request("http://t", { method: "PATCH", body: JSON.stringify({ incognito: true }) }), params);
    setNow("2026-12-09T10:05:00"); // a second "on" changes nothing, so logs nothing
    await PATCH(new Request("http://t", { method: "PATCH", body: JSON.stringify({ incognito: true }) }), params);
    expect(await admin`select count(*)::int as n from incognito_switch where at >= '2026-12-09'`).toEqual([{ n: 1 }]);
    const { resetDemo } = await import("../src/server/demo-reset.ts");
    await resetDemo(admin);
    expect(await admin`select count(*)::int as n from incognito_switch`).toEqual([{ n: 0 }]);
    expect((await get("2026-12-14T09:00:00")).moment?.kind).toBe("welcome_back");
  });
});
