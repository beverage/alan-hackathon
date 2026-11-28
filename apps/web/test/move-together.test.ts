// Move Together scaffold: every fixture parses with its schema, every stub route answers, stepping the demo clock gives
// the companion's cards in order, the doctor boundary holds, the private store is out of reach of every route that is
// not the member's own, the fixed sentences a friend reads carry no health word, and the AI functions' guards hold
// with the stub provider. No database needed.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { setNow, stubProvider } from "@base/core";
import * as S from "@base/shared";
import { draftPlan, rankSessions, readFeedback, readIntent, wordMoment, writeNudge, type Candidate } from "../src/server/move-together-ai.ts";
import { backOff, dropsToAsk, type Proposal } from "../src/server/move-together-backoff.ts";
import { canSet, decide, type DecideInput } from "../src/server/move-together-delegate.ts";
import { careLevel, hasHealthWord, momentLine, say } from "../src/server/move-together-words.ts";

const dir = new URL("../../../packs/move-together/fixtures/", import.meta.url);
const load = async (name: string): Promise<unknown> =>
  (await import(`../../../packs/move-together/fixtures/${name}.json`, { with: { type: "json" } })).default;

const schemaOf: Record<string, z.ZodType> = {
  "home-sophie": S.MemberHome,
  "home-marc": S.MemberHome,
  sessions: S.SessionList,
  booking: S.BookingCreated,
  "check-in": S.CheckInResult,
  pause: S.Pause,
  friendship: S.Friendship,
  sharing: S.Member,
  profile: S.Profile,
  plan: S.Plan,
  clinician: S.ClinicianView,
  projector: S.ProjectorCurrent,
  "demo-clock": S.DemoClock,
  signals: S.MemberSignals,
  fairplay: S.FairPlay,
  moments: z.array(z.object({ level: S.CareLevel, moment: S.Moment })),
  memory: S.MemoryList,
  feed: S.Feed,
  actions: S.ActionLog,
  mandate: S.Mandate,
  "draft-plan": S.DraftPlanOutput,
  "rank-sessions": S.RankSessionsOutput,
  "read-feedback": S.ReadFeedbackOutput,
  "read-intent": S.ReadIntentOutput,
  nudge: S.NudgeOutput,
};

describe("move-together fixtures", () => {
  it("has a schema for every fixture but the timetable", () => {
    const files = readdirSync(dir).filter((f) => f.endsWith(".json") && f !== "timetable.json").map((f) => f.slice(0, -5));
    expect(files.sort()).toEqual(Object.keys(schemaOf).sort());
  });

  it.each(Object.entries(schemaOf))("%s parses with its schema", async (name, schema) => {
    const data = await load(name);
    expect(() => schema.parse(data)).not.toThrow();
  });

  it("projector fixture carries no health word", async () => {
    expect(hasHealthWord(JSON.stringify(await load("projector")))).toBe(false);
  });

  it("nothing in the feed for friends, a pair, the people involved or a club carries a health word", async () => {
    const feed = S.Feed.parse(await load("feed"));
    for (const i of feed.items.filter((i) => i.audience !== "member")) expect([i.text, hasHealthWord(i.text)]).toEqual([i.text, false]);
  });
});

const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const post = (data: unknown, method = "POST") =>
  new Request("http://test/", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
const get = () => new Request("http://test/");

describe("move-together stub routes", () => {
  afterEach(() => setNow(null));

  it("answer with a body their schema accepts", async () => {
    setNow("2026-12-02T13:45:00");
    const line = (lineId: string) => ({ params: Promise.resolve({ id: "sophie", lineId }) });
    const r = {
      home: await (await import("../app/api/members/[id]/home/route.ts")).GET(get(), id("marc")),
      sessions: await (await import("../app/api/members/[id]/sessions/route.ts")).GET(get(), id("sophie")),
      profile: await (await import("../app/api/members/[id]/profile/route.ts")).GET(get(), id("sophie")),
      sharing: await (await import("../app/api/members/[id]/sharing/route.ts")).PATCH(post({ incognito: true }, "PATCH"), id("sophie")),
      signals: await (await import("../app/api/members/[id]/signals/route.ts")).GET(get(), id("sophie")),
      moment: await (await import("../app/api/members/[id]/moment/route.ts")).GET(get(), id("sophie")),
      answer: await (await import("../app/api/members/[id]/answers/route.ts")).POST(post({ momentId: "mo-sophie-2", choice: "loved_it" }), id("sophie")),
      memory: await (await import("../app/api/members/[id]/memory/route.ts")).GET(get(), id("sophie")),
      edit: await (await import("../app/api/members/[id]/memory/[lineId]/route.ts")).PATCH(post({ text: "Pilates, yes" }, "PATCH"), line("mem-2")),
      forget: await (await import("../app/api/members/[id]/memory/[lineId]/route.ts")).DELETE(get(), line("mem-4")),
      feed: await (await import("../app/api/members/[id]/feed/route.ts")).GET(get(), id("sophie")),
      say: await (await import("../app/api/members/[id]/say/route.ts")).POST(post({ text: "hello" }), id("sophie")),
      mandate: await (await import("../app/api/members/[id]/mandate/route.ts")).GET(get(), id("sophie")),
      checkIn: await (await import("../app/api/check-ins/route.ts")).POST(post({ memberId: "sophie", method: "code", code: "731904" })),
      pause: await (await import("../app/api/pauses/route.ts")).POST(post({ memberId: "sophie", week: "2026-11-30" })),
      friendship: await (await import("../app/api/friendships/route.ts")).POST(post({ a: "sophie", b: "marc" })),
      clinician: await (await import("../app/api/clinician/members/[id]/route.ts")).GET(get(), id("sophie")),
      plan: await (await import("../app/api/plans/[id]/route.ts")).PATCH(post({ weeklyDose: 2 }, "PATCH"), id("plan-sophie")),
      approve: await (await import("../app/api/plans/[id]/approve/route.ts")).POST(post({ clinicianId: "claire" }), id("plan-sophie")),
      projector: await (await import("../app/api/projector/current/route.ts")).GET(),
      clock: await (await import("../app/api/demo/clock/route.ts")).POST(post({ now: "2026-12-02T12:25:00" })),
      reset: await (await import("../app/api/demo/reset/route.ts")).POST(),
      fairplay: await (await import("../app/api/fairplay/route.ts")).GET(),
    };
    for (const [name, res] of Object.entries(r)) expect([name, res.status < 300]).toEqual([name, true]);
    expect(S.MemberHome.parse(await r.home.json()).member.id).toBe("marc");
    expect(S.Member.parse(await r.sharing.json())).toMatchObject({ sharing: true, incognito: true });
    expect(S.MemoryList.parse(await r.edit.json()).lines.find((l) => l.id === "mem-2")?.text).toBe("Pilates, yes");
    expect(S.MemoryList.parse(await r.forget.json()).lines.map((l) => l.id)).not.toContain("mem-4");
    expect(S.Feed.parse(await r.feed.json()).items.every((i) => i.at <= "2026-12-02T13:45:00")).toBe(true);
    expect(S.Friendship.parse(await r.friendship.json())).toMatchObject({ a: "marc", b: "sophie" });
    expect(S.Plan.parse(await r.plan.json()).weeklyDose).toBe(2);
    expect(S.DemoClock.parse(await r.clock.json()).now).toBe("2026-12-02T12:25:00");
  });

  it("refuse a body that fails its schema", async () => {
    const res = await (await import("../app/api/check-ins/route.ts")).POST(post({ memberId: "sophie", method: "code", code: "12" }));
    expect(res.status).toBe(400);
  });
});

describe("move-together companion (checks 1, 2, 3 and 5 of companion.md, on the stubs)", () => {
  afterEach(() => setNow(null));

  const momentAt = async (member: string, t: string) => {
    setNow(t);
    const res = await (await import("../app/api/members/[id]/moment/route.ts")).GET(get(), id(member));
    return S.CurrentMoment.parse(await res.json());
  };
  const answer = async (member: string, body: S.AnswerMoment) => {
    const res = await (await import("../app/api/members/[id]/answers/route.ts")).POST(post(body), id(member));
    return S.AnswerResult.parse(await res.json());
  };

  it("stepping the clock gives Sophie's cards in the demo's order, and one moment at most", async () => {
    const steps = [
      ["2026-12-02T12:25:00", "slow_start"],
      ["2026-12-02T13:45:00", "afterwards"],
      ["2026-12-02T13:50:00", "ease_off"],
      ["2026-12-03T09:00:00", "friend_going"],
      ["2026-12-08T09:00:00", "standing_offer"],
    ] as const;
    for (const [t, kind] of steps) expect([t, (await momentAt("sophie", t)).moment?.kind]).toEqual([t, kind]);
    expect((await momentAt("sophie", "2026-12-02T08:00:00")).moment).toBeNull();
  });

  it("step 1: \"not this one\" books nothing (the yes needs Postgres: move-together-act.test.ts)", async () => {
    setNow("2026-12-02T12:25:00");
    const notThis = await answer("sophie", { momentId: "mo-sophie-1", choice: "not_this_one" });
    expect([notThis.booking, notThis.actions]).toEqual([null, []]);
  });

  it("step 2: liked it but stiff moves to ease off (the swap needs Postgres: move-together-act.test.ts)", async () => {
    setNow("2026-12-02T13:45:00");
    const after = await answer("sophie", { momentId: "mo-sophie-2", choice: "loved_it", words: "Loved it, my back is a bit stiff" });
    expect([after.level, after.message]).toEqual(["ease_off", say("easeOff")]);
  });

  it("a red-flag sentence gets the fixed doctor line, nothing booked, and the same Berries as any answer", async () => {
    setNow("2026-12-02T13:45:00");
    const fine = await answer("sophie", { momentId: "mo-sophie-2", choice: "loved_it" });
    const red = await answer("sophie", { momentId: "mo-sophie-2", choice: "fine", words: "My left leg went numb on the way home" });
    expect([red.level, red.message, red.booking]).toEqual(["see_doctor", say("seeDoctor"), null]);
    expect(red.help).toEqual([say("doctorToday"), say("emergency")]);
    expect(red.berries).toBe(fine.berries);
  });

  it("steps 6 and 7: an activity outside the plan is refused and logged; a red flag books nothing", async () => {
    const sayIt = async (text: string) => {
      const res = await (await import("../app/api/members/[id]/say/route.ts")).POST(post({ text }), id("sophie"));
      return S.SayResult.parse(await res.json());
    };
    const run = await sayIt("Book me the interval run on Saturday");
    expect(run.actions.map((a) => [a.action, a.outcome, a.reason])).toEqual([["book", "refused", "outside_plan"]]);
    const numb = await sayIt("My leg has gone numb");
    expect([numb.level, numb.message, numb.actions[0]?.reason]).toEqual(["see_doctor", say("seeDoctor"), "see_doctor"]);
    expect(numb.actions.some((a) => a.outcome === "done")).toBe(false);
  });

  it("the mandate route refuses to raise what can't be raised, and to change contact_doctor (check 2)", async () => {
    const patch = async (data: unknown) =>
      (await import("../app/api/members/[id]/mandate/route.ts")).PATCH(post(data, "PATCH"), id("sophie"));
    expect((await patch({ action: "spend_berries", level: "auto" })).status).toBe(403);
    expect((await patch({ action: "share_with_clinician", level: "auto" })).status).toBe(403);
    expect((await patch({ action: "contact_doctor", level: "ask" })).status).toBe(403);
    const standing = await patch({ action: "book", level: "auto", standing: { patternId: "c08-s2", friendId: "marc" } });
    expect(S.Mandate.parse(await standing.json()).entries.find((e) => e.action === "book")).toMatchObject({ level: "auto", standing: { patternId: "c08-s2" } });
  });

  it("careLevel: the phrase list wins over the model, the model can only make it gentler", () => {
    const calm = { liked: true, pain: "down" as const, tired: false, timeConflict: false };
    expect(careLevel({ words: "fever and my back hurts", feelings: [8, 9], read: calm })).toBe("see_doctor");
    expect(careLevel({ words: "", feelings: [4, 3], read: null })).toBe("ease_off");
    expect(careLevel({ words: "", feelings: [3, 7], read: null })).toBe("carry_on");
    expect(careLevel({ words: "a bit sore", feelings: [], read: calm })).toBe("ease_off");
    expect(careLevel({ words: "", feelings: [], read: { ...calm, pain: "up" } })).toBe("ease_off");
    expect(careLevel({ words: "great class", feelings: [7], read: calm })).toBe("carry_on");
  });
});

describe("move-together delegate: decide() (checks 1 and 3 of companion.md, section 12)", () => {
  const base: DecideInput = { action: "book", origin: "proposal", herYes: false, level: "ask", care: "carry_on", incognito: false, sharing: true, inPlan: true, doseLeft: 2 };
  it("never does an ask without her yes, and never does a never", () => {
    expect(decide(base).outcome).toBe("asked");
    expect(decide({ ...base, origin: "standing" }).outcome).toBe("asked");
    expect(decide({ ...base, herYes: true }).outcome).toBe("done");
    expect(decide({ ...base, herYes: true, level: "never" })).toEqual({ outcome: "refused", reason: "mandate_never" });
    expect(decide({ ...base, action: "spend_berries", level: "auto" }).outcome).toBe("asked");
    expect(decide({ ...base, action: "share_with_clinician", level: "auto" }).outcome).toBe("asked");
    expect(decide({ ...base, action: "contact_doctor", herYes: true, level: "auto" }).outcome).toBe("refused");
    expect(decide({ ...base, origin: "standing", level: "auto" }).outcome).toBe("done");
  });
  it("refuses outside the plan, beyond the dose, at see_doctor, and anything but gentler at ease_off", () => {
    const yes = { ...base, herYes: true, level: "auto" as const };
    expect(decide({ ...yes, inPlan: false }).reason).toBe("outside_plan");
    expect(decide({ ...yes, doseLeft: 0 }).reason).toBe("beyond_dose");
    expect(decide({ ...yes, care: "see_doctor" }).reason).toBe("see_doctor");
    expect(decide({ ...yes, care: "ease_off", gentler: false }).reason).toBe("not_gentler");
    expect(decide({ ...yes, care: "ease_off", gentler: true }).outcome).toBe("done");
  });
  it("refuses a session that clashes with her calendar, after the plan and the doctor boundary (section 13)", () => {
    const yes = { ...base, herYes: true, level: "auto" as const };
    expect(decide({ ...yes, free: false })).toEqual({ outcome: "refused", reason: "busy" });
    expect(decide({ ...yes, free: false, origin: "standing" }).reason).toBe("busy");
    expect(decide({ ...yes, free: false, inPlan: false }).reason).toBe("outside_plan");
    expect(decide({ ...yes, free: false, care: "see_doctor" }).reason).toBe("see_doctor");
    expect(decide({ ...yes, free: true }).outcome).toBe("done");
    expect(decide({ ...yes, action: "release_spot", free: false }).reason).toBe(null);
  });
  it("tells no friend in incognito or with sharing off, and does nothing on its own in incognito", () => {
    const tell = { ...base, action: "tell_friend" as const, level: "auto" as const };
    expect(decide(tell).outcome).toBe("done");
    expect(decide({ ...tell, incognito: true }).reason).toBe("incognito");
    expect(decide({ ...tell, sharing: false }).reason).toBe("sharing_off");
    expect(decide({ ...base, origin: "standing", level: "auto", incognito: true }).reason).toBe("incognito");
  });
  it("canSet: only actions that may be raised go to auto", () => {
    expect([canSet("book", "auto"), canSet("pause_week", "auto"), canSet("spend_berries", "auto"), canSet("contact_doctor", "ask")]).toEqual([true, true, false, false]);
  });
});

describe("move-together backing off (check 12 of companion.md, one test per row of section 12's table)", () => {
  let n = 0;
  const p = (at: string, over: Partial<Proposal> = {}): Proposal => ({
    id: `p${++n}`, kind: "friend_going", at, activity: "pilates", start: "12:30", status: "accepted", choice: "yes",
    feeling: null, answeredAt: at, ...over,
  });
  const no = (at: string, over: Partial<Proposal> = {}) => p(at, { status: "declined", choice: "not_this_one", ...over });

  it("nothing in her history holds anything back", () => {
    expect(backOff([p("2026-12-01T09:00:00")], "2026-12-02T09:00:00")).toEqual({ quietUntil: null, silent: false, lessOf: [], askWhy: null, again: null });
  });

  it("one \"not this one\": no question, that activity drops, nothing new before the next day", () => {
    const b = backOff([no("2026-12-03T09:00:00", { activity: "walking" })], "2026-12-03T15:00:00");
    expect([b.quietUntil, b.lessOf, b.askWhy]).toEqual(["2026-12-04T00:00:00", ["walking"], null]);
    expect(backOff([no("2026-12-03T09:00:00")], "2026-12-04T00:00:00").quietUntil).toBeNull();
  });

  it("\"not now\": the same proposal may come back once, not before three hours", () => {
    const later = p("2026-12-02T12:25:00", { id: "mo-1", status: "later", choice: "not_now" });
    expect(backOff([later], "2026-12-02T13:00:00").again).toEqual({ id: "mo-1", from: "2026-12-02T15:25:00" });
    expect(backOff([later, p("2026-12-02T15:30:00", { repeatOf: "mo-1", status: "later", choice: "not_now" })], "2026-12-02T16:00:00").again).toBeNull();
  });

  it("two declines of the same activity or the same hour: ask why once", () => {
    const two = [no("2026-12-01T09:00:00", { start: "09:00" }), no("2026-12-03T09:00:00", { start: "18:00" })];
    expect(backOff(two, "2026-12-05T09:00:00").askWhy).toEqual({ activity: "pilates", start: null });
    const hours = [no("2026-12-01T09:00:00", { activity: "walking" }), no("2026-12-03T09:00:00", { activity: "swimming" })];
    expect(backOff(hours, "2026-12-05T09:00:00").askWhy).toEqual({ activity: null, start: "12:30" });
    const asked = [...two, p("2026-12-04T09:00:00", { kind: "two_declines", choice: "bad_time" })];
    expect(backOff(asked, "2026-12-05T09:00:00").askWhy).toBeNull();
  });

  it("\"not feeling well\", or a feeling of 4 or lower: quiet for two days", () => {
    const unwell = p("2026-12-02T13:45:00", { kind: "two_declines", choice: "not_feeling_well" });
    expect(backOff([unwell], "2026-12-03T09:00:00").quietUntil).toBe("2026-12-04T13:45:00");
    expect(backOff([p("2026-12-02T13:45:00", { kind: "afterwards", choice: "fine", feeling: 4 })], "2026-12-03T09:00:00").quietUntil).toBe("2026-12-04T13:45:00");
    expect(backOff([p("2026-12-02T13:45:00", { kind: "afterwards", choice: "fine", feeling: 5 })], "2026-12-03T09:00:00").quietUntil).toBeNull();
  });

  it("two ignored proposals in a row: silent for seven days, and an answer in between resets it", () => {
    const ignored = (at: string) => p(at, { status: "ignored", choice: null, answeredAt: null });
    const b = backOff([ignored("2026-12-03T09:00:00"), ignored("2026-12-05T09:00:00")], "2026-12-06T09:00:00");
    expect([b.silent, b.quietUntil]).toEqual([true, "2026-12-12T09:00:00"]);
    expect(backOff([ignored("2026-12-03T09:00:00"), p("2026-12-04T09:00:00"), ignored("2026-12-05T09:00:00")], "2026-12-06T09:00:00").silent).toBe(false);
    expect(backOff([ignored("2026-12-03T09:00:00"), ignored("2026-12-05T09:00:00")], "2026-12-12T09:00:00").silent).toBe(false);
  });

  it("two undone automatic actions of the same kind drop that action back to ask first", () => {
    const undone = { action: "book" as const, origin: "standing" as const, outcome: "undone" as const };
    expect(dropsToAsk([undone])).toEqual([]);
    expect(dropsToAsk([undone, { ...undone, origin: "proposal" }])).toEqual([]);
    expect(dropsToAsk([undone, undone, { ...undone, action: "move_booking" }])).toEqual(["book"]);
  });
});

describe("move-together private store (check 4 of companion.md)", () => {
  const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const privateModule = join(web, "src/server/move-together-private.ts");
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((f) => {
      const p = join(d, f);
      return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(f) ? [p] : [];
    });
  const sources = [...walk(join(web, "app")), ...walk(join(web, "src"))];

  /** Every module a file reaches through relative or "@/" imports. */
  function reach(file: string, seen = new Set<string>()): Set<string> {
    if (seen.has(file)) return seen;
    seen.add(file);
    for (const [, spec] of readFileSync(file, "utf8").matchAll(/(?:from|import)\s*\(?\s*"(\.{1,2}\/[^"]+|@\/[^"]+)"/g)) {
      const base = spec!.startsWith("@/") ? join(web, "src", spec!.slice(2)) : resolve(dirname(file), spec!);
      const target = [base, `${base}.ts`, `${base}.tsx`].find((p) => /\.tsx?$/.test(p) && sources.includes(p));
      if (target) reach(target, seen);
    }
    return seen;
  }

  it("no route outside the member's own (and the demo reset) reaches the private store", () => {
    const api = join(web, "app/api");
    const routes = sources.filter((f) => f.startsWith(api) && /route\.ts$/.test(f));
    const others = routes.filter((f) => !f.startsWith(join(api, "members/[id]")) && !f.startsWith(join(api, "demo/reset")));
    expect(others.length).toBeGreaterThan(5);
    for (const f of others) expect([f.slice(web.length), reach(f).has(privateModule)]).toEqual([f.slice(web.length), false]);
  });

  it("only the private module names a private table, and no web page reaches it", () => {
    const named = sources.filter((f) => /private_(profile|wearable_day|signal|moment|answer|memory|mandate|action)/.test(readFileSync(f, "utf8")));
    expect(named).toEqual([privateModule]);
    const pages = sources.filter((f) => /page\.tsx$/.test(f));
    for (const f of pages) expect([f.slice(web.length), reach(f).has(privateModule)]).toEqual([f.slice(web.length), false]);
  });
});

describe("move-together fixed sentences (check 6 of companion.md)", () => {
  it("say nothing about health in what a friend or the club screen reads", () => {
    const shared = [
      say("invitation", { friend: "Marc", activity: "Pilates", start: "12:30" }),
      say("nudgeFriend", { member: "Sophie", activity: "Pilates", start: "12:30" }),
      say("friendsWillSee", { friends: "Marc" }),
      say("paused"),
      say("rankFallback"),
      say("tellFriendJoining", { member: "Sophie", activity: "Pilates", day: "Wednesday", start: "12:30" }),
      say("tellFriendCantMake", { member: "Sophie", activity: "Swimming", day: "Thursday" }),
    ];
    for (const s of shared) expect([s, hasHealthWord(s)]).toEqual([s, false]);
  });

  it("have a fallback line for every moment", () => {
    const vars = { friend: "Marc", activity: "Pilates", start: "12:30", dose: 3, from: "Thursday's swim", to: "Friday's Pilates" };
    for (const kind of S.MomentKind.options) expect(momentLine(kind, vars).length).toBeGreaterThan(10);
  });
});

describe("move-together AI guards", () => {
  const activities: S.ActivityType[] = [
    { id: "pilates", label: "Pilates", intensity: "low", backPainStatus: "suitable" },
    { id: "walking", label: "Walking", intensity: "low", backPainStatus: "suitable" },
    { id: "swimming", label: "Swimming", intensity: "low", backPainStatus: "suitable" },
    { id: "boxing", label: "Boxing", intensity: "high", backPainStatus: "not_listed" },
  ];
  const session = (id: string): Candidate => ({
    id, patternId: null, clubId: null, activity: "pilates", name: id, area: "Paris", date: "2026-12-02",
    start: "12:30", durationMin: 45, priceEur: 12, spotsLeft: 5, createdBy: null, friendsGoing: 0,
  });

  it("draftPlan answers from its fixture with the stub, and rejects boxing", async () => {
    const ok = await draftPlan(stubProvider(), { summary: "", activities });
    expect(ok.source).toBe("model");
    const boxing = stubProvider({
      "move-together.draftPlan": JSON.stringify({ limits: [], weeklyDose: 3, activityTypes: [{ activityId: "boxing", reason: "x", source: "x" }, { activityId: "walking", reason: "x", source: "x" }] }),
    });
    expect((await draftPlan(boxing, { summary: "", activities })).source).toBe("fallback");
  });

  it("rankSessions keeps only candidates and refuses a health word in a shared reason", async () => {
    const candidates = [session("c08-s2@2026-12-02"), session("c10-s2@2026-12-02"), session("c02-s1@2026-12-02")];
    expect((await rankSessions(stubProvider(), { plan: "", candidates })).source).toBe("model");
    const unknown = stubProvider({ "move-together.rankSessions": JSON.stringify({ items: [{ sessionId: "nope", privateReason: "x", sharedReason: "x" }] }) });
    expect((await rankSessions(unknown, { plan: "", candidates })).source).toBe("fallback");
    const leak = stubProvider({ "move-together.rankSessions": JSON.stringify({ items: [{ sessionId: candidates[0]!.id, privateReason: "x", sharedReason: "Easy on your back" }] }) });
    expect((await rankSessions(leak, { plan: "", candidates })).source).toBe("fallback");
  });

  it("readFeedback answers from its fixture with the stub", async () => {
    const r = await readFeedback(stubProvider(), { kind: "afterwards", activity: "Pilates", choice: "loved_it", words: "great" });
    expect(r).toMatchObject({ source: "model", value: { liked: true } });
  });

  it("wordMoment fills its blanks, and falls back on a medication or an unknown blank", async () => {
    const vars = { friend: "Marc", activity: "Pilates", start: "12:30" };
    const input = { kind: "slow_start" as const, vars, level: "carry_on" as const };
    expect(await wordMoment(stubProvider(), input)).toBe("Marc is going to Pilates at 12:30. Want to go together?");
    const pill = stubProvider({ "move-together.wordMoment": "Take a painkiller and join {friend}" });
    expect(await wordMoment(pill, input)).toBe(momentLine("slow_start", vars));
    const blank = stubProvider({ "move-together.wordMoment": "{name}, {friend} is going" });
    expect(await wordMoment(blank, input)).toBe(momentLine("slow_start", vars));
  });

  it("writeNudge: what the friend reads is always the fixed sentence", async () => {
    const leak = stubProvider({ "move-together.writeNudge.friend": "Sophie's back is sore, take her along" });
    const n = await writeNudge(leak, { member: "Sophie", friend: "Marc", activity: "Pilates", start: "12:30" });
    expect(n.forFriend).toBe(say("nudgeFriend", { member: "Sophie", activity: "Pilates", start: "12:30" }));
  });

  it("readIntent answers from its fixture with the stub", async () => {
    const r = await readIntent(stubProvider(), { text: "book me the interval run on Saturday", moment: null });
    expect(r).toMatchObject({ source: "model", value: { kind: "request", request: { action: "book" } } });
  });
});
