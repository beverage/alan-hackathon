// What the companion remembers (companion.md, section 13): the remembering table and recall as plain code, then the
// answers, undo and memory routes against a real Postgres (TEST_DATABASE_URL), with the demo's answers.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { seedMomentFixtures } from "../../../packs/move-together/seed.ts";
import { migrate, seed } from "../../../db/run.ts";
import { act, undo } from "../src/server/move-together-act.ts";
import { eventFor, fold, friendWeight, lineId, memoryAllows, rowsFor, STEP, type MemoryRow } from "../src/server/move-together-memory.ts";
import { clearPrivate, recall, remember } from "../src/server/move-together-private.ts";
import { say } from "../src/server/move-together-words.ts";

const labels = { activity: { pilates: "Pilates", swimming: "Swimming" }, friend: { marc: "Marc" } };
const row = (kind: MemoryRow["kind"], key: string, weight: number, at: string, over: Partial<MemoryRow> = {}): MemoryRow =>
  ({ kind, key, weight, text: "", at, forgets: false, ...over });

describe("move-together memory, plain code (companion.md, section 13)", () => {
  const at = "2026-12-02T12:26:00";
  it("each row of the remembering table moves the weights it names, and only those (check 3)", () => {
    const w = (e: Parameters<typeof rowsFor>[0]) => rowsFor(e, at).map((r) => [r.kind, r.key, r.weight]);
    expect(w({ kind: "yes", activity: "pilates", start: "12:30", friendId: "marc" })).toEqual([["activity", "pilates", 0.2], ["hour", "12:30", 0.2], ["friend", "marc", 0.2]]);
    expect(w({ kind: "yes", activity: "pilates", start: "12:30", friendId: null })).toEqual([["activity", "pilates", 0.2], ["hour", "12:30", 0.2]]);
    expect(w({ kind: "not_this_one", activity: "pilates" })).toEqual([["activity", "pilates", -0.2]]);
    expect(w({ kind: "bad_time", start: "14:30" })).toEqual([["hour", "14:30", -0.5]]);
    expect(w({ kind: "not_for_me", activity: "swimming" })).toEqual([["activity", "swimming", -0.5]]);
    expect(w({ kind: "loved_it", activity: "pilates" })).toEqual([["activity", "pilates", 0.2]]);
    expect(w({ kind: "undone", activity: "pilates", start: "17:00" })).toEqual([["activity", "pilates", -0.2], ["hour", "17:00", -0.2]]);
  });

  it("reads an answer as an event; not feeling well, not now and a moment with no session move nothing", () => {
    const s = { activity: "pilates", start: "12:30" };
    expect(eventFor({ kind: "slow_start", action: "book" }, "yes", s, "marc")).toEqual({ kind: "yes", ...s, friendId: "marc" });
    expect(eventFor({ kind: "ease_off", action: "swap_gentler" }, "yes", s, null)?.kind).toBe("yes");
    expect(eventFor({ kind: "standing_offer", action: null }, "yes", s, "marc")).toBeNull();
    expect(eventFor({ kind: "two_declines", action: null }, "bad_time", s, null)).toEqual({ kind: "bad_time", start: "12:30" });
    expect(eventFor({ kind: "afterwards", action: null }, "loved_it", s, null)).toEqual({ kind: "loved_it", activity: "pilates" });
    for (const choice of ["not_now", "not_feeling_well", "fine"]) expect(eventFor({ kind: "slow_start", action: "book" }, choice, s, null)).toBeNull();
    expect(eventFor({ kind: "slow_start", action: "book" }, "yes", null, null)).toBeNull();
  });

  it("adds up to now, between -1 and 1, newest line first, with the fixed sentences", () => {
    const rows = [
      row("activity", "pilates", 0.6, "2026-12-01T10:00:00"), row("activity", "pilates", 0.6, "2026-12-02T10:00:00"),
      row("hour", "14:30", -0.5, "2026-12-02T11:00:00"), row("friend", "marc", 0.2, "2026-12-02T09:00:00"),
      row("activity", "swimming", 0.2, "2026-12-03T09:00:00"), // after now: hidden
    ];
    const { lines, weights } = fold("sophie", rows, "2026-12-02T12:00:00", labels);
    expect(lines.map((l) => [l.id, l.text, l.weight])).toEqual([
      [lineId("hour", "14:30"), say("memoryBadHour", { start: "14:30" }), -0.5],
      [lineId("activity", "pilates"), say("memoryLikesActivity", { activity: "Pilates" }), 1],
      [lineId("friend", "marc"), say("memoryLikesFriend", { friend: "Marc" }), 0.2],
    ]);
    expect(weights.activity.swimming).toBeUndefined();
  });

  it("forgets from a forgets row on, keeps her words, and leaves out a line back at 0", () => {
    const rows = [
      row("activity", "pilates", 0.4, "2026-12-01T10:00:00"), row("activity", "pilates", 0, "2026-12-02T10:00:00", { forgets: true }),
      row("activity", "swimming", 0.2, "2026-12-01T10:00:00"), row("activity", "swimming", -0.2, "2026-12-01T11:00:00"),
      row("answer", "mo-1", 0, "2026-12-01T12:00:00", { text: "“Great” (Tuesday)" }),
      row("hour", "12:30", 0.2, "2026-12-01T12:00:00"), row("hour", "12:30", 0, "2026-12-01T13:00:00", { text: "Lunchtime is best" }),
    ];
    const { lines, weights } = fold("sophie", rows, "2026-12-02T12:00:00", labels);
    expect(lines.map((l) => [l.kind, l.text, l.weight])).toEqual([["hour", "Lunchtime is best", 0.2], ["answer", "“Great” (Tuesday)", 0]]);
    expect([weights.activity.pilates, weights.activity.swimming]).toEqual([undefined, 0]);
  });

  it("keeps an activity or an hour at -0.5 or lower out of a proposal, and puts liked friends first", () => {
    const w = { activity: { swimming: -0.5, pilates: 0.4 }, hour: { "14:30": -0.6 }, friend: { marc: 0.5, lea: -0.1 } };
    expect(memoryAllows(w, { activity: "pilates", start: "12:30" })).toBe(true);
    expect(memoryAllows(w, { activity: "swimming", start: "12:30" })).toBe(false);
    expect(memoryAllows(w, { activity: "pilates", start: "14:30" })).toBe(false);
    expect(memoryAllows(w, { activity: "walking", start: "10:00" })).toBe(true);
    expect([friendWeight(w, ["lea", "marc"]), friendWeight(w, ["lea"]), friendWeight(w, [])]).toEqual([0.5, 0, 0]);
  });
});

const url = process.env.TEST_DATABASE_URL;
const schema = `t_memory_${process.pid}`;
const post = (data: unknown, method = "POST") =>
  new Request("http://t/x", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
const get = () => new Request("http://t/x");
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const line = (lineId: string) => ({ params: Promise.resolve({ id: "sophie", lineId }) });

describe.skipIf(!url)("move-together memory against Postgres", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const answer = async (body: S.AnswerMoment) => {
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    return S.AnswerResult.parse(await (await POST(post(body), id("sophie"))).json());
  };
  const memory = async () => {
    const { GET } = await import("../app/api/members/[id]/memory/route.ts");
    return S.MemoryList.parse(await (await GET(get(), id("sophie"))).json()).lines;
  };
  const weightOf = async (lineKey: string) => (await memory()).find((l) => l.id === lineKey)?.weight;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    await seedMomentFixtures(sql, true);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:25:00");
    for (const t of ["booking", "check_in", "invitation", "private_action", "private_memory", "private_answer"]) await sql`delete from ${sql(t)}`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("step 1: a yes remembers Pilates, 12:30 and Marc, once however many times she answers", async () => {
    await answer({ momentId: "mo-sophie-1", choice: "yes" });
    await answer({ momentId: "mo-sophie-1", choice: "yes" });
    expect((await memory()).map((l) => [l.text, l.weight])).toEqual(expect.arrayContaining([
      [say("memoryLikesActivity", { activity: "Pilates" }), 0.2], [say("memoryGoodHour", { start: "12:30" }), 0.2], [say("memoryLikesFriend", { friend: "Marc" }), 0.2],
    ]));
    expect(await memory()).toHaveLength(3);
  });

  it("step 1: \"not this one\" books nothing, and Pilates weighs less", async () => {
    const notThis = await answer({ momentId: "mo-sophie-1", choice: "not_this_one" });
    expect([notThis.booking, notThis.actions]).toEqual([null, []]);
    expect((await memory()).map((l) => [l.text, l.weight])).toEqual([[say("memoryNotActivity", { activity: "Pilates" }), -0.2]]);
  });

  it("step 2: liked it but stiff moves to ease off, and keeps her words as she gave them", async () => {
    setNow("2026-12-02T13:45:00");
    const after = await answer({ momentId: "mo-sophie-2", choice: "loved_it", words: "Loved it, my back is a bit stiff" });
    expect([after.level, after.message]).toEqual(["ease_off", say("easeOff")]);
    const lines = await memory();
    expect(lines.find((l) => l.kind === "answer")?.text).toBe("“Loved it, my back is a bit stiff” (Wednesday, after Pilates)");
    expect(lines.find((l) => l.id === lineId("activity", "pilates"))?.weight).toBe(STEP.lovedIt);
  });

  it("a red-flag sentence gets the fixed doctor line, nothing booked, and the same Berries as any answer", async () => {
    setNow("2026-12-02T13:45:00");
    const fine = await answer({ momentId: "mo-sophie-2", choice: "loved_it" });
    const red = await answer({ momentId: "mo-sophie-2", choice: "fine", words: "My left leg went numb on the way home" });
    expect([red.level, red.message, red.booking]).toEqual(["see_doctor", say("seeDoctor"), null]);
    expect(red.help).toEqual([say("doctorToday"), say("emergency")]);
    expect(red.berries).toBe(fine.berries);
  });

  it("stepping the clock back hides what she said after it", async () => {
    await answer({ momentId: "mo-sophie-1", choice: "yes" });
    setNow("2026-12-02T12:00:00");
    expect(await memory()).toEqual([]);
  });

  it("a check-in together counts for the activity and the friend", async () => {
    await sql`insert into check_in (id, member_id, session_id, at, method) values
      ('ci-s', 'sophie', 'c08-s2@2026-12-02', '2026-12-02T12:20:00', 'code'), ('ci-m', 'marc', 'c08-s2@2026-12-02', '2026-12-02T12:18:00', 'code')`;
    expect([await weightOf(lineId("activity", "pilates")), await weightOf(lineId("friend", "marc"))]).toEqual([STEP.checkIn, STEP.checkIn]);
  });

  it("a deleted line stays deleted: an older check-in doesn't bring it back, and its weight reads as 0 (check 5)", async () => {
    await sql`insert into check_in (id, member_id, session_id, at, method) values ('ci-s', 'sophie', 'c08-s2@2026-12-02', '2026-12-02T12:20:00', 'code')`;
    await answer({ momentId: "mo-sophie-1", choice: "yes" });
    const { DELETE, PATCH } = await import("../app/api/members/[id]/memory/[lineId]/route.ts");
    const pilates = lineId("activity", "pilates");
    const left = S.MemoryList.parse(await (await DELETE(get(), line(pilates))).json()).lines;
    expect(left.map((l) => l.id)).not.toContain(pilates);
    expect((await recall(sql, "sophie", "2026-12-02T12:25:00")).weights.activity.pilates).toBeUndefined();
    expect(await sql`select * from private_memory where key = 'pilates' and not forgets`).toHaveLength(0);
    expect((await DELETE(get(), line(pilates))).status).toBe(404);
    // Editing a line keeps its weight and shows her words.
    const edited = S.MemoryList.parse(await (await PATCH(post({ text: "Lunchtime is best" }, "PATCH"), line(lineId("hour", "12:30")))).json()).lines;
    expect(edited.find((l) => l.id === lineId("hour", "12:30"))).toMatchObject({ text: "Lunchtime is best", weight: 0.2 });
    expect((await PATCH(post({ text: "x" }, "PATCH"), line("mem-nothing"))).status).toBe(404);
  });

  it("undoing a booking makes that activity and hour weigh less", async () => {
    const made = await act(sql, { memberId: "sophie", action: "book", sessionId: "c08-s3@2026-12-04", origin: "said", herYes: true, care: "carry_on" });
    expect(await undo(sql, "sophie", made!.line.id)).toBe("done");
    const { weights } = await recall(sql, "sophie", "2026-12-02T12:25:00");
    expect([weights.activity.pilates, weights.hour["17:00"]]).toEqual([STEP.undone, STEP.undone]);
  });

  it("\"bad time\" keeps that hour out of every proposal (check 2, on the filter: moments() isn't built yet)", async () => {
    await remember(sql, "sophie", { kind: "bad_time", start: "14:30" }, "2026-12-02T12:00:00", "mo-test");
    const { weights } = await recall(sql, "sophie", "2026-12-02T12:25:00");
    expect(memoryAllows(weights, { activity: "swimming", start: "14:30" })).toBe(false);
    expect(memoryAllows(weights, { activity: "swimming", start: "18:30" })).toBe(true);
  });

  it("the demo reset deletes what the app remembered", async () => {
    await answer({ momentId: "mo-sophie-1", choice: "yes" });
    await clearPrivate(sql);
    expect(await memory()).toEqual([]);
  });
});
