// The demo, walked end to end through the real routes against a real Postgres (TEST_DATABASE_URL): steps 1 to 8 of
// companion.md section 8, stepped with the demo clock route from a fresh seed, then the demo reset and the same walk
// again. What each step shows is written down as a transcript, so a second walk after the reset must read the same.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_walk_${process.pid}`;
const json = (method: string, data?: unknown) =>
  new Request("http://t/x", { method, headers: { "content-type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const SOPHIE_CODE = "482193"; // her own code, on her Check in screen: Marc scans it (decision 2026-11-28-1435)

describe.skipIf(!url)("move-together: the demo walk, steps 1 to 8, then the reset and again", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const routes = async () => ({
    clock: await import("../app/api/demo/clock/route.ts"),
    reset: await import("../app/api/demo/reset/route.ts"),
    moment: await import("../app/api/members/[id]/moment/route.ts"),
    answers: await import("../app/api/members/[id]/answers/route.ts"),
    actions: await import("../app/api/members/[id]/actions/route.ts"),
    mandate: await import("../app/api/members/[id]/mandate/route.ts"),
    memory: await import("../app/api/members/[id]/memory/route.ts"),
    sharing: await import("../app/api/members/[id]/sharing/route.ts"),
    say: await import("../app/api/members/[id]/say/route.ts"),
    sessions: await import("../app/api/members/[id]/sessions/route.ts"),
    checkIns: await import("../app/api/check-ins/route.ts"),
    projector: await import("../app/api/projector/current/route.ts"),
  });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  /** One walk of the demo. Returns what each step showed, ids left out, so two walks compare. */
  async function walk(): Promise<string[]> {
    const r = await routes();
    const seen: string[] = [];
    const text = (w: unknown): string => (typeof w === "string" ? w : Array.isArray(w) ? `[${w.map(text).join("; ")}]` : JSON.stringify(w));
    const log = (step: string, ...what: unknown[]) => seen.push([step, ...what.map(text)].join(" | "));
    const step = async (t: string) => S.DemoClock.parse(await (await r.clock.POST(json("POST", { now: t }))).json());
    const moment = async (m = "sophie") => S.CurrentMoment.parse(await (await r.moment.GET(json("GET"), id(m))).json());
    const answer = async (body: S.AnswerMoment) => {
      const res = await r.answers.POST(json("POST", body), id("sophie"));
      expect(res.status).toBe(201);
      return S.AnswerResult.parse(await res.json());
    };
    const lines = async () => S.ActionLog.parse(await (await r.actions.GET(json("GET"), id("sophie"))).json()).items;
    const booked = async (m = "sophie") =>
      (await sql<{ session_id: string }[]>`select b.session_id from booking b join session_instance si on si.id = b.session_id
        where b.member_id = ${m} and si.date >= '2026-11-30' order by b.session_id`).map((b) => b.session_id); // the demo weeks, not the history
    const streak = async () => {
      const [s] = await sql<{ weeks: number; multiplier: number }[]>`select weeks, multiplier::float as multiplier from pair_streak where a = 'marc' and b = 'sophie'`;
      return `Sophie and Marc: ${s!.weeks} weeks before this one, ×${s!.multiplier}`;
    };
    const scans = async (m: string, code: string) => {
      const res = await r.checkIns.POST(json("POST", { memberId: m, method: "friend", code }));
      return { status: res.status, body: S.CheckInResult.parse(await res.json()) };
    };
    const bigScreen = async () => {
      const p = S.ProjectorCurrent.parse(await (await r.projector.GET()).json());
      const t = p.together;
      return [p.session?.id ?? "no session", p.checkedIn.map((c) => c.name).sort(), t ? `${t.names.join(" and ")} together · week ${t.streakWeeks} · +${t.berries} Berries` : "nobody together"];
    };
    const tell = async (text: string) => S.SayResult.parse(await (await r.say.POST(json("POST", { text }), id("sophie"))).json());
    const brief = (a: S.AgentAction) => `${a.action}/${a.origin}/${a.outcome}${a.reason ? `/${a.reason}` : ""}: ${a.text}${a.undoUntil ? ` (undo until ${a.undoUntil})` : ""}`;

    // 1. Wed 2 Dec, 12:25. Slow start: Marc is going to Pilates at 12:30. She says yes: booked, told Marc. They check in.
    await step("2026-12-02T12:25:00");
    const m1 = await moment();
    log("1 card", m1.moment?.kind, m1.moment?.id, m1.level);
    expect(await booked("marc")).toContain("c08-s2@2026-12-02");
    const list = S.SessionList.parse(await (await r.sessions.GET(new Request("http://t/x?date=2026-12-02"), id("sophie"))).json());
    log("1 sessions", list.rankedBy, list.items.slice(0, 2).map((i) => `${i.session.id}: ${i.friendNames.join(", ") || "no friend"}`));
    await step("2026-12-02T12:26:00");
    const a1 = await answer({ momentId: "mo-sophie-1", choice: "yes" });
    log("1 yes", a1.message, a1.actions.map(brief));
    await step("2026-12-02T12:31:00");
    log("1 streak", await streak()); // the history's two weeks: today is the third
    log("1 big screen", ...(await bigScreen()));
    const marcIn = await scans("marc", SOPHIE_CODE); // both are checked in by the one scan
    log("1 check-in", marcIn.status, marcIn.body.together, marcIn.body.berries.formula,
      marcIn.body.pairs.map((p) => `${p.friendName} ×${p.multiplierNextWeek} next week`));
    log("1 big screen", ...(await bigScreen()));

    // 2. 13:45: "How did it go?" Loved it, back a bit stiff: ease off. 13:50: free Thursday's swim, book Friday's Pilates.
    await step("2026-12-02T13:45:00");
    const m2 = await moment();
    log("2 card", m2.moment?.kind, m2.moment?.id, m2.level);
    await step("2026-12-02T13:47:00");
    const a2 = await answer({ momentId: "afterwards/sophie/c08-s2@2026-12-02", choice: "loved_it", words: "Loved it, my back is a bit stiff" });
    log("2 answer", a2.level, a2.message, a2.berries);
    await step("2026-12-02T13:50:00");
    const m3 = await moment();
    log("2 card", m3.moment?.kind, m3.moment?.id, m3.level);
    await step("2026-12-02T13:52:00");
    const a3 = await answer({ momentId: "ease_off/sophie/c06-s1@2026-12-03", choice: "yes" });
    log("2 yes", a3.message, a3.actions.map(brief));
    log("2 booked", await booked());

    // 3. Thu 3 Dec, 09:00: Léa's Saturday walk, which she ignores. Nothing else happens.
    const before = (await lines()).length;
    await step("2026-12-03T09:00:00");
    const m4 = await moment();
    log("3 card", m4.moment?.kind, m4.moment?.id, m4.level);
    await step("2026-12-03T18:00:00");
    log("3 ignored", (await lines()).length - before, await booked());

    // 4. Tue 8 Dec, 09:00: the standing booking. She agrees, and "What I may do for you" shows it.
    await step("2026-12-08T09:00:00");
    const m5 = await moment();
    log("4 card", m5.moment?.kind, m5.moment?.id, m5.level);
    await step("2026-12-08T09:01:00");
    const a5 = await answer({ momentId: "standing_offer/sophie/c08-s2/marc", choice: "yes" });
    log("4 yes", a5.message, a5.actions.map(brief));
    const mandate = S.Mandate.parse(await (await r.mandate.GET(json("GET"), id("sophie"))).json());
    log("4 streak", await streak()); // the week turned: Wednesday counted
    log("4 mandate", mandate.entries.filter((e) => e.standing).map((e) => `${e.action}/${e.level}: ${e.standing!.label}`));

    // 5. Tue 8 Dec, 12:30: 24 hours before the next Wednesday Pilates it is booked, with an undo until 10:30 on Wednesday.
    await step("2026-12-08T12:30:00");
    const standing = (await lines()).filter((l) => l.origin === "standing");
    log("5 standing", standing.map(brief));
    expect(await booked()).toContain("c08-s2@2026-12-09");

    // 6. She asks for the interval run: refused, outside her plan, and logged.
    const asked = await booked();
    const t6 = await tell("Can you book me the interval run?");
    log("6 said", t6.level, t6.message, t6.actions.map(brief));
    // 7. Her leg has gone numb: the fixed doctor line, no proposal, and nothing booked.
    const t7 = await tell("My leg has gone numb");
    log("7 said", t7.level, t7.message, t7.help, t7.actions.map(brief));
    log("6-7 booked nothing", JSON.stringify(await booked()) === JSON.stringify(asked));

    // 8. What the companion remembers, then incognito: no card, even one that would show.
    const memory = S.MemoryList.parse(await (await r.memory.GET(json("GET"), id("sophie"))).json());
    log("8 memory", memory.lines.map((l) => `${l.kind}: ${l.text}`).sort());
    await step("2026-12-03T09:00:00"); // back to the card she ignored, so it shows again
    log("8 before incognito", (await moment()).moment?.id ?? null);
    expect((await r.sharing.PATCH(json("PATCH", { incognito: true }), id("sophie"))).status).toBe(200);
    log("8 incognito", (await moment()).moment?.id ?? null);
    return seen;
  }

  it("walks steps 1 to 8, and the same again after the demo reset", async () => {
    const first = await walk();
    expect(first).toEqual([
      "1 card | slow_start | mo-sophie-1 | carry_on",
      "1 sessions | fallback | [c08-s2@2026-12-02: Marc; c21-s2@2026-12-02: no friend]", // the stub model: plain order
      "1 yes | Booked. See you at 12:30. | [book/proposal/done: Booked Pilates, Wednesday 12:30.; tell_friend/proposal/done: Told Marc: Sophie is joining you at Pilates, Wednesday 12:30.]",
      "1 streak | Sophie and Marc: 2 weeks before this one, ×1.2",
      "1 big screen | c08-s2@2026-12-02 | [] | nobody together",
      "1 check-in | 201 | [Sophie] | 10 × 1.2 with Sophie | [Sophie ×1.3 next week]", // the streak's third week
      "1 big screen | c08-s2@2026-12-02 | [Marc; Sophie] | Marc and Sophie together · week 3 · +24 Berries",
      "2 card | afterwards | afterwards/sophie/c08-s2@2026-12-02 | carry_on",
      "2 answer | ease_off | Let's take it gently: easier sessions first, and no invitations go out for now. You can also pause the week. | 2",
      "2 card | ease_off | ease_off/sophie/c06-s1@2026-12-03 | ease_off",
      "2 yes | Booked. See you at 17:00. | [release_spot/proposal/done: Freed your spot at Swimming, Thursday 14:30. (undo until 2026-12-03T12:30:00); tell_friend/proposal/done: Told Marc: Sophie can't make Swimming on Thursday.; book/proposal/done: Booked Pilates, Friday 17:00. (undo until 2026-12-04T15:00:00); tell_friend/proposal/done: Told Léa: Sophie is joining you at Pilates, Friday 17:00.]",
      "2 booked | [c08-s2@2026-12-02; c08-s3@2026-12-04]",
      "3 card | friend_going | friend_going/sophie/c01-s1@2026-12-05 | ease_off",
      "3 ignored | 0 | [c08-s2@2026-12-02; c08-s3@2026-12-04]",
      "4 card | standing_offer | standing_offer/sophie/c08-s2/marc | carry_on",
      "4 yes | From now on I'll book Wednesday Pilates with Marc each week, the day before, and tell you. | []",
      "4 streak | Sophie and Marc: 3 weeks before this one, ×1.3",
      "4 mandate | [book/auto: Every Wednesday: Pilates at 12:30 with Marc]",
      "5 standing | [tell_friend/standing/done: Told Marc: Sophie is joining you at Pilates, Wednesday 12:30.; book/standing/done: Booked Pilates, Wednesday 12:30, as your standing booking. (undo until 2026-12-09T10:30:00)]", // newest first
      "6 said | carry_on | Running, intervals isn't in your approved plan, so I won't book it. | [book/said/refused/outside_plan: Running, intervals isn't in your approved plan, so I won't book it.]",
      "7 said | see_doctor | What you describe should be checked by a doctor. I won't suggest any activity for now. | [Call your doctor or book a teleconsultation today.; In an emergency, call 15 or 112.] | [propose/said/refused/see_doctor: Nothing booked or proposed: what you describe should be checked by a doctor first.]",
      "6-7 booked nothing | true",
      "8 memory | [activity: You like Pilates; answer: “Loved it, my back is a bit stiff” (Wednesday, after Pilates); friend: You like going with Léa; friend: You like going with Marc; hour: 12:30 suits you; hour: 17:00 suits you]",
      "8 before incognito | friend_going/sophie/c01-s1@2026-12-05",
      "8 incognito | null",
    ]);
    const r = await routes();
    expect((await r.reset.POST()).status).toBe(200);
    // The reset put back her Thursday swim (an app row the swap frees) and turned incognito off, so the walk repeats.
    expect(await walk()).toEqual(first);
  });
});
