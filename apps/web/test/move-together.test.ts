// Move Together scaffold: every fixture parses with its schema, every stub route answers, the fixed sentences a
// friend reads carry no health word, and the AI functions' guards hold with the stub provider. No database needed.
import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { stubProvider } from "@base/core";
import * as S from "@base/shared";
import { draftPlan, rankSessions, readCheckup, writeNudge, type Candidate } from "../src/server/move-together-ai.ts";
import { hasHealthWord, say } from "../src/server/move-together-words.ts";

const dir = new URL("../../../packs/move-together/fixtures/", import.meta.url);
const load = async (name: string): Promise<unknown> =>
  (await import(`../../../packs/move-together/fixtures/${name}.json`, { with: { type: "json" } })).default;

const schemaOf: Record<string, z.ZodType> = {
  "home-sophie": S.MemberHome,
  "home-marc": S.MemberHome,
  sessions: S.SessionList,
  booking: S.BookingCreated,
  "check-in": S.CheckInResult,
  checkup: S.CheckupResult,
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
  "draft-plan": S.DraftPlanOutput,
  "rank-sessions": S.RankSessionsOutput,
  "read-checkup": S.CheckupSignals,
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
});

describe("move-together stub routes", () => {
  const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
  const post = (data: unknown, method = "POST") =>
    new Request("http://test/", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
  const get = () => new Request("http://test/");

  it("answer with a body their schema accepts", async () => {
    const r = {
      home: await (await import("../app/api/members/[id]/home/route.ts")).GET(get(), id("marc")),
      sessions: await (await import("../app/api/members/[id]/sessions/route.ts")).GET(get(), id("sophie")),
      profile: await (await import("../app/api/members/[id]/profile/route.ts")).GET(get(), id("sophie")),
      sharing: await (await import("../app/api/members/[id]/sharing/route.ts")).PATCH(post({ sharing: false }, "PATCH"), id("sophie")),
      signals: await (await import("../app/api/members/[id]/signals/route.ts")).GET(get(), id("sophie")),
      booking: await (await import("../app/api/bookings/route.ts")).POST(post({ memberId: "sophie", sessionId: "c08-s2@2026-12-02" })),
      checkIn: await (await import("../app/api/check-ins/route.ts")).POST(post({ memberId: "sophie", method: "code", code: "731904" })),
      checkup: await (await import("../app/api/checkups/route.ts")).POST(post({ memberId: "sophie", pain: 5, words: "ok" })),
      pause: await (await import("../app/api/pauses/route.ts")).POST(post({ memberId: "sophie", week: "2026-11-30", reason: null })),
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
    expect(S.Member.parse(await r.sharing.json()).sharing).toBe(false);
    expect(S.Friendship.parse(await r.friendship.json())).toMatchObject({ a: "marc", b: "sophie" });
    expect(S.Plan.parse(await r.plan.json()).weeklyDose).toBe(2);
    expect(S.DemoClock.parse(await r.clock.json()).now).toBe("2026-12-02T12:25:00");
    (await import("@base/core")).setNow(null);
  });

  it("refuse a body that fails its schema", async () => {
    const res = await (await import("../app/api/check-ins/route.ts")).POST(post({ memberId: "sophie", method: "code", code: "12" }));
    expect(res.status).toBe(400);
  });
});

describe("move-together fixed sentences", () => {
  it("say nothing about health in what a friend or the club screen reads", () => {
    const shared = [
      say("invitation", { friend: "Marc", activity: "Pilates", start: "12:30" }),
      say("nudgeFriend", { member: "Sophie", activity: "Pilates", start: "12:30" }),
      say("friendsWillSee", { friends: "Marc" }),
      say("paused"),
      say("rankFallback"),
    ];
    for (const s of shared) expect([s, hasHealthWord(s)]).toEqual([s, false]);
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

  it("readCheckup always marks a phrase from the list as worrying", async () => {
    const calm = stubProvider({ "move-together.readCheckup": JSON.stringify({ painUp: false, wantsChange: false, worryingSymptom: false, nothingToDo: true }) });
    const r = await readCheckup(calm, { pain: 4, previousPain: 3, words: "my leg feels numb" });
    expect(r.value.worryingSymptom).toBe(true);
  });

  it("writeNudge falls back when the friend's message names a health word", async () => {
    const leak = stubProvider({ "move-together.writeNudge.friend": "Sophie's back is sore, take her along" });
    const n = await writeNudge(leak, { member: "Sophie", friend: "Marc", activity: "Pilates", start: "12:30" });
    expect(n.forFriend).toBe(say("nudgeFriend", { member: "Sophie", activity: "Pilates", start: "12:30" }));
  });
});
