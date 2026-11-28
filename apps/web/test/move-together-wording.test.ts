// The companion's own words (companion.md, sections 4 and 8): the model words a card once, when the clock reaches it,
// as a template with blanks; plain code fills them from the card. No name or value reaches the model, a refused
// wording keeps the fixed text, "talk to a doctor" is never worded, and polls never call the model.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow, stubProvider, type ModelRequest, type Provider } from "@base/core";
import { connect } from "@base/db";
import { CurrentMoment, type Moment } from "@base/shared";
import { seedMomentFixtures } from "../../../packs/move-together/seed.ts";
import { migrate, seed } from "../../../db/run.ts";
import { fillTemplate, wordTemplate } from "../src/server/move-together-ai.ts";
import { setProvider } from "../src/server/model.ts";
import { cardVars, meaningOf, wordDue, wordedText, type WordingStore } from "../src/server/move-together-wording.ts";

const recording = (answer: string | ((req: ModelRequest) => string)) => {
  const seen: ModelRequest[] = [];
  const model: Provider = { name: "recording", generate: async (req) => (seen.push(req), typeof answer === "string" ? answer : answer(req)) };
  return { seen, model, sent: () => seen.map((r) => `${r.system}\n${r.prompt}`).join("\n") };
};

const card = (over: Partial<Moment> = {}): Moment => ({
  id: "mo-1", memberId: "sophie", kind: "slow_start", at: "2026-12-02T12:25:00",
  text: "A slow start to the week. Marc is going to Pilates at 12:30. Want to go together?",
  session: { id: "c08-s2@2026-12-02", name: "Pilates Collective République", activity: "Pilates", date: "2026-12-02", start: "12:30" },
  friendName: "Marc", action: "book", replaces: null,
  choices: [{ id: "yes", label: "Yes" }, { id: "not_now", label: "Not now" }], feeling: false, words: false, ...over,
});
const swap = card({
  id: "mo-3", kind: "ease_off", friendName: "Léa", action: "swap_gentler",
  text: "Take it easier this week? I can free Thursday's swim with Marc and book Friday's Pilates with Léa instead.",
  session: { id: "c08-s3@2026-12-04", name: "Pilates Collective République", activity: "Pilates", date: "2026-12-04", start: "17:00" },
  replaces: { id: "c06-s1@2026-12-03", name: "Parmentier Lane Swim", activity: "Swimming", date: "2026-12-03", start: "14:30", friendName: "Marc" },
});

describe("cardVars and wordedText", () => {
  it("take each blank's value from the card itself", () => {
    expect(cardVars(card())).toEqual({ friend: "Marc", activity: "Pilates", start: "12:30", day: "Wednesday" });
    expect(cardVars(swap)).toMatchObject({ from: "Thursday's Swimming with Marc", to: "Friday's Pilates with Léa" });
    expect(cardVars(card({ friendName: null, session: null }))).toEqual({});
  });

  it("fill the model's template from the card, and keep the stored text when a blank has no value", () => {
    expect(wordedText(card(), "{friend} is off to {activity} at {start}. Come along?")).toBe("Marc is off to Pilates at 12:30. Come along?");
    expect(wordedText(card({ friendName: null }), "{friend} is off to {activity}. Come along?")).toBe(card().text);
    expect(wordedText(card(), null)).toBe(card().text);
    expect(fillTemplate("{a} and {b}", { a: 1 })).toBeNull();
  });
});

describe("meaningOf: the card's own text, values taken out", () => {
  it("keeps the card's own words, with blanks where its values were", () => {
    expect(meaningOf(card(), cardVars(card()))).toBe("A slow start to the week. {friend} is going to {activity} at {start}. Want to go together?");
    const walk = card({
      kind: "friend_going", friendName: "Léa", text: "Léa is walking at Montsouris on Saturday at 10:00. Join her?",
      session: { id: "c01-s1@2026-12-05", name: "Montsouris walkers", activity: "Walking", date: "2026-12-05", start: "10:00" },
    });
    expect(meaningOf(walk, cardVars(walk))).toBe("{friend} is walking at Montsouris on {day} at {start}. Join her?");
  });

  it("gives up when a name would stay in it, so no name reaches the model", () => {
    expect(meaningOf(swap, cardVars(swap))).toBeNull(); // "swim with Marc" isn't one of its values
    // Any member's name counts, not only the card's friends: here a card with no friend that names Sophie.
    const own = card({ friendName: null, text: "Sophie, Pilates at 12:30 is still on?" });
    expect(meaningOf(own, cardVars(own), ["Sophie Martin", "Marc"])).toBeNull();
    expect(meaningOf(own, cardVars(own), ["Marc"])).toBe("Sophie, {activity} at {start} is still on?");
  });

  it("takes values out as whole words only", () => {
    const al = card({ friendName: "Al", text: "Also, Al is going to Running club. Join?",
      session: { id: "s@2026-12-02", name: "Run club", activity: "Run", date: "2026-12-02", start: "18:00" } });
    expect(meaningOf(al, cardVars(al))).toBe("Also, {friend} is going to Running club. Join?");
  });
});

describe("wordTemplate", () => {
  it("sends the blanks' names and the fixed line written with them, never a value", async () => {
    const r = recording("{friend} is heading to {activity} at {start}. Want to join?");
    const t = await wordTemplate(r.model, { kind: "slow_start", blanks: Object.keys(cardVars(card())), level: "carry_on" });
    expect(t).toBe("{friend} is heading to {activity} at {start}. Want to join?");
    for (const value of ["Marc", "Pilates", "12:30", "Wednesday"]) expect([value, r.sent().includes(value)]).toEqual([value, false]);
    expect(r.sent()).toContain("{friend} is going to {activity} at {start}"); // the meaning to keep, with blanks
  });

  it("refuses an unknown blank, a medication or an empty answer; and asks nothing when the fixed line needs a missing blank", async () => {
    const blanks = ["friend", "activity", "start"];
    expect(await wordTemplate(recording("{name}, {friend} is going").model, { kind: "slow_start", blanks, level: "carry_on" })).toBeNull();
    expect(await wordTemplate(recording("Take a painkiller and join {friend}").model, { kind: "slow_start", blanks, level: "carry_on" })).toBeNull();
    expect(await wordTemplate(recording("  ").model, { kind: "slow_start", blanks, level: "carry_on" })).toBeNull();
    const r = recording("anything");
    expect(await wordTemplate(r.model, { kind: "dose_reached", blanks: [], level: "carry_on" })).toBeNull(); // needs {dose}
    expect(r.seen).toHaveLength(0);
  });

  it("with the card's meaning, offers only the blanks it uses, and refuses a card that greets the friend", async () => {
    const blanks = ["friend", "activity", "start", "day"];
    const how = { kind: "afterwards" as const, blanks, level: "carry_on" as const, meaning: "How did {activity} go?" };
    const r = recording("How was {activity} today?");
    expect(await wordTemplate(r.model, how)).toBe("How was {activity} today?");
    expect(r.seen[0]!.system).toContain("Use only these blanks, written in braces: activity.");
    expect(await wordTemplate(recording("Hey {friend}, how did {activity} go?").model, how)).toBeNull(); // {friend} not offered
    const withFriend = { ...how, meaning: "How did {activity} with {friend} go?" };
    expect(await wordTemplate(recording("{friend}, how was {activity}?").model, withFriend)).toBeNull(); // speaks to the friend
    expect(await wordTemplate(recording("Hi {friend}! How was {activity}?").model, withFriend)).toBeNull();
    expect(await wordTemplate(recording("How was {activity} with {friend}?").model, withFriend)).toBe("How was {activity} with {friend}?");
  });

  it("refuses a wording that drops the question her buttons answer", async () => {
    const ask = { kind: "friend_going" as const, blanks: ["friend", "activity"], level: "carry_on" as const, meaning: "{friend} is going to {activity}. Join?" };
    expect(await wordTemplate(recording("{friend} is off to {activity} today.").model, ask)).toBeNull();
    expect(await wordTemplate(recording("{friend} is off to {activity}. Coming?").model, ask)).toBe("{friend} is off to {activity}. Coming?");
  });
});

describe("wordDue: a step of the clock", () => {
  const store = (cards: (Moment & { weeklyDose?: number })[], care: "carry_on" | "ease_off" | "see_doctor" = "carry_on") => {
    const saved = new Map<string, string>();
    const s: WordingStore = {
      toWord: async () => cards.map((c) => ({ memberId: c.memberId, momentId: c.id })),
      cards: async () => cards,
      care: async () => care,
      names: async () => ["Sophie", "Marc", "Léa"],
      wordOnce: async (_sql, id, generate) => {
        const wording = await generate();
        if (!wording) return false;
        saved.set(id, wording);
        return true;
      },
    };
    return { s, saved };
  };
  const sql = undefined as never; // the store above never touches it

  it("words each moment that came, once each, in parallel", async () => {
    const r = recording((req) => (req.system.includes("I can free") ? "Gentler this week? I'll swap {from} for {to}." : "{friend} is at {activity} at {start}. Join?"));
    const { s, saved } = store([card(), swap]);
    expect(await wordDue(sql, r.model, s, "2026-12-02T12:00:00", "2026-12-04T09:00:00")).toBe(2);
    expect(r.seen).toHaveLength(2);
    expect(saved.get("mo-1")).toBe("{friend} is at {activity} at {start}. Join?");
    expect(wordedText(swap, saved.get("mo-3")!)).toBe("Gentler this week? I'll swap Thursday's Swimming with Marc for Friday's Pilates with Léa.");
  });

  it("keeps the approved dose out of the prompt and fills it at read time", async () => {
    const dose = { ...card({ kind: "dose_reached", friendName: null, session: null, text: "That's your 5 sessions this week. Rest counts too." }), weeklyDose: 5 };
    const template = "You've completed {dose} sessions. Time to rest.";
    const r = recording(template);
    const { s, saved } = store([dose]);
    expect(await wordDue(sql, r.model, s, "2026-12-02T12:00:00", "2026-12-02T12:30:00")).toBe(1);
    expect(r.sent()).toContain("{dose}");
    expect(r.sent()).not.toContain("5");
    expect(wordedText(dose, saved.get(dose.id)!)).toBe("You've completed 5 sessions. Time to rest.");
    expect(wordedText(dose, "You did 3 sessions.")).toBe(dose.text);
    expect(wordedText({ ...dose, weeklyDose: 1 }, template)).toBe("You've completed 1 session. Time to rest.");
    expect(await wordDue(sql, recording("You did 3 sessions.").model, store([dose]).s, "2026-12-02T12:00:00", "2026-12-02T12:30:00")).toBe(0);
  });

  it("words nothing at 'talk to a doctor', with the stub provider, or when the clock doesn't move forward", async () => {
    const r = recording("{friend} is at {activity}. Join?");
    expect(await wordDue(sql, r.model, store([card()], "see_doctor").s, "2026-12-02T12:00:00", "2026-12-02T12:30:00")).toBe(0);
    expect(await wordDue(sql, stubProvider(), store([card()]).s, "2026-12-02T12:00:00", "2026-12-02T12:30:00")).toBe(0);
    expect(await wordDue(sql, r.model, store([card()]).s, "2026-12-02T12:30:00", "2026-12-02T12:00:00")).toBe(0);
    expect(r.seen).toHaveLength(0);
  });

  it("never words a card whose yes changes the mandate (the standing offer)", async () => {
    const r = recording("{friend} is at {activity} at {start}. Want to come?");
    const offer = card({ id: "mo-5", kind: "standing_offer", text: "Shall I just book Wednesday Pilates with Marc every week from now on? You can undo each one." });
    const { s, saved } = store([offer, card()]);
    expect(await wordDue(sql, r.model, s, "2026-12-02T12:00:00", "2026-12-08T09:00:00")).toBe(1);
    expect([...saved.keys()]).toEqual(["mo-1"]);
  });

  it("a failing store or model for one card never fails the step", async () => {
    const r = recording("{friend} is at {activity} at {start}. Join?");
    const { s } = store([card(), card({ id: "mo-2" })]);
    let first = true;
    const wordOnce = s.wordOnce;
    s.wordOnce = async (...args) => { if (first) { first = false; throw new Error("db down"); } return wordOnce(...args); };
    expect(await wordDue(sql, r.model, s, "2026-12-02T12:00:00", "2026-12-02T12:30:00")).toBe(1);
  });

  it("keeps the fixed text when the model fails", async () => {
    const down: Provider = { name: "down", generate: async () => Promise.reject(new Error("down")) };
    const { s, saved } = store([card()]);
    expect(await wordDue(sql, down, s, "2026-12-02T12:00:00", "2026-12-02T12:30:00")).toBe(0);
    expect(saved.size).toBe(0);
  });
});

const url = process.env.TEST_DATABASE_URL;
const schema = `t_wording_${process.pid}`;

describe.skipIf(!url)("through the clock and the moment route, against the database", () => {
  const db = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const r = recording("{friend} is heading to {activity} at {start}. Want to join?");

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(db, schema);
    await seed(db);
    await seedMomentFixtures(db, true);
    setProvider(r.model);
  });
  afterAll(async () => {
    setProvider(null);
    setNow(null);
    await db.unsafe(`drop schema if exists "${schema}" cascade`);
    await db.end();
    const { db: pool } = await import("@base/db");
    await pool().end();
  });

  const step = async (t: string) => {
    const { POST } = await import("../app/api/demo/clock/route.ts");
    await POST(new Request("http://t/api/demo/clock", { method: "POST", body: JSON.stringify({ now: t }) }));
  };
  const moment = async () => {
    const { GET } = await import("../app/api/members/[id]/moment/route.ts");
    return CurrentMoment.parse(await (await GET(new Request("http://t/x"), { params: Promise.resolve({ id: "sophie" }) })).json()).moment;
  };

  it("uses the member's approved dose when generating and displaying the completion card", async () => {
    const { findMoment, wordingStore } = await import("../src/server/move-together-private.ts");
    const at = "2026-12-04T17:50:00";
    const model = recording("That's {dose} sessions for the week. Time to rest.");
    await db`update plan set weekly_dose = 5 where id = 'plan-sophie'`;
    try {
      expect(await wordDue(db, model.model, wordingStore, "2026-12-04T17:49:00", at)).toBe(1);
      expect((await findMoment(db, "sophie", "mo-sophie-6", at))?.text).toBe("That's 5 sessions for the week. Time to rest.");
      await db`update plan set weekly_dose = 4 where id = 'plan-sophie'`;
      expect((await findMoment(db, "sophie", "mo-sophie-6", at))?.text).toBe("That's 4 sessions for the week. Time to rest.");
      expect(model.sent()).toContain("{dose}");
      expect(model.sent()).not.toContain("5");
    } finally {
      await db`update plan set weekly_dose = 3 where id = 'plan-sophie'`;
    }
  });

  it("serializes overlapping wording requests for the same moment", async () => {
    const { wordingStore } = await import("../src/server/move-together-private.ts");
    let calls = 0;
    const run = () => wordingStore.wordOnce(db, "mo-sophie-7", async () => {
      calls++;
      return "Welcome back.";
    });
    expect((await Promise.all([run(), run()])).sort()).toEqual([false, true]);
    expect(calls).toBe(1);
  });

  it("a step words the card that came; every poll then reads the same words with no model call; the reset clears them", async () => {
    await step("2026-12-02T12:00:00");
    const before = r.seen.length;
    await step("2026-12-02T12:25:00");
    const m = await moment();
    expect(m?.id).toBe("mo-sophie-1");
    expect(r.seen.length).toBeGreaterThan(before);
    expect(m!.text).toBe(`${m!.friendName} is heading to ${m!.session!.activity} at ${m!.session!.start}. Want to join?`);
    const calls = r.seen.length;
    for (let i = 0; i < 3; i++) expect((await moment())!.text).toBe(m!.text);
    await step("2026-12-02T12:25:00"); // the same time again: nothing new to word
    expect(r.seen.length).toBe(calls);
    const { wordingStore } = await import("../src/server/move-together-private.ts");
    expect(await wordingStore.wordOnce(db, "mo-sophie-1", async () => { throw new Error("already worded"); })).toBe(false);
    expect((await moment())!.text).toBe(m!.text);
    const { POST: reset } = await import("../app/api/demo/reset/route.ts");
    await reset();
    const [{ n }] = await db<{ n: number }[]>`select count(*)::int as n from private_moment where wording is not null`;
    expect(n).toBe(0);
  });
});
