// act() against a real Postgres (TEST_DATABASE_URL): checks 7, 10 and 11 of companion.md, section 12, steps 1 and 2
// of the demo through the answers route, and the log and undo routes.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { seedMomentFixtures } from "../../../packs/move-together/seed.ts";
import { migrate, seed } from "../../../db/run.ts";
import { book } from "../src/server/move-together-bookings.ts";
import { act, swap, undo, type ActInput, type SwapInput } from "../src/server/move-together-act.ts";
import { listActions, setMandate } from "../src/server/move-together-private.ts";
import { hasHealthWord, say } from "../src/server/move-together-words.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_act_${process.pid}`;
const post = (data: unknown) => new Request("http://t/x", { method: "POST", body: JSON.stringify(data) });
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const get = () => new Request("http://t/x");

describe.skipIf(!url)("move-together act(): book and tell_friend", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const yes = (over: Partial<ActInput>): ActInput => ({
    memberId: "sophie", action: "book", sessionId: "c08-s3@2026-12-04", origin: "proposal", herYes: true, care: "carry_on", ...over,
  });
  const rows = (table: string) => sql.unsafe(`select * from ${table} order by id`);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    await seedMomentFixtures(sql, true);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:25:00");
    await sql`delete from booking`;
    await sql`delete from invitation`;
    await sql`delete from private_action`;
    await sql`delete from private_answer`; // a red flag in one test would rightly hold in the next
    await sql`update member set incognito = false, sharing = true`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("step 1: a yes on the card books Pilates and tells Marc, with two log lines and fixed words", async () => {
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    const res = S.AnswerResult.parse(await (await POST(post({ momentId: "mo-sophie-1", choice: "yes" }), id("sophie"))).json());
    expect(res.booking?.sessionId).toBe("c08-s2@2026-12-02");
    expect(res.actions.map((a) => [a.action, a.outcome])).toEqual([["book", "done"], ["tell_friend", "done"]]);
    expect(await rows("booking")).toMatchObject([{ member_id: "sophie", session_id: "c08-s2@2026-12-02", source: "app" }]);
    const [card] = await rows("invitation");
    expect(card).toMatchObject({ for_member: "marc", about_member: "sophie", session_id: "c08-s2@2026-12-02" });
    expect(card!.text).toBe(say("tellFriendJoining", { member: "Sophie", activity: "Pilates", day: "Wednesday", start: "12:30" }));
    expect(hasHealthWord(card!.text)).toBe(false);
    expect((await listActions(sql, "sophie", "2026-12-02T23:59:59")).length).toBe(2);
  });

  it("a standing booking cannot send an update to a friend who withdrew sharing", async () => {
    await sql`update member set sharing = false where id = 'marc'`;
    const result = await act(sql, yes({ action: "tell_friend", origin: "standing", friendId: "marc" }));
    expect(result).toBeNull();
    expect(await rows("invitation")).toHaveLength(0);
  });

  it("a red flag in her words refuses the booking: nothing booked, nobody told, the refusal logged", async () => {
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    const res = S.AnswerResult.parse(
      await (await POST(post({ momentId: "mo-sophie-1", choice: "yes", words: "yes but my leg is numb" }), id("sophie"))).json(),
    );
    expect([res.booking, res.actions.map((a) => [a.action, a.outcome, a.reason])]).toEqual([null, [["book", "refused", "see_doctor"]]]);
    expect([await rows("booking"), await rows("invitation")]).toEqual([[], []]);
  });

  it("check 11: the companion's booking and a manual one write the same row", async () => {
    const { POST } = await import("../app/api/bookings/route.ts");
    expect((await POST(post({ memberId: "sophie", sessionId: "c08-s3@2026-12-04" }))).status).toBe(201);
    const manual = await rows("booking");
    await sql`delete from booking`;
    await act(sql, yes({}));
    expect(await rows("booking")).toEqual(manual);
  });

  it("check 7: at ask, nothing happens without her yes; at never, nothing at all", async () => {
    expect((await act(sql, yes({ herYes: false })))?.line.outcome).toBe("asked");
    await sql`insert into private_mandate (member_id, action, level) values ('sophie', 'book', 'never')`;
    expect((await act(sql, yes({})))?.line).toMatchObject({ outcome: "refused", reason: "mandate_never" });
    await sql`delete from private_mandate`;
    expect(await rows("booking")).toEqual([]);
  });

  it("refuses outside the plan and beyond the dose, and at ease off books only gentle sessions", async () => {
    const run = (await sql`select id from session_instance where activity not in ('pilates', 'walking', 'swimming') limit 1`)[0]!.id;
    expect((await act(sql, yes({ sessionId: run })))?.line.reason).toBe("outside_plan");
    const inPlan = await sql`select id from session_instance where activity in ('pilates', 'walking', 'swimming')
      and date between '2026-11-30' and '2026-12-06' order by id limit 4`;
    for (const s of inPlan.slice(0, 3)) expect((await act(sql, yes({ sessionId: s.id })))?.line.outcome).toBe("done");
    expect((await act(sql, yes({ sessionId: inPlan[3]!.id })))?.line.reason).toBe("beyond_dose");
    await sql`delete from booking`;
    const hard = (await sql`select si.id from session_instance si join activity_type t on t.id = si.activity
      where si.activity in ('pilates', 'walking', 'swimming') and t.intensity <> 'low' limit 1`)[0];
    if (hard) expect((await act(sql, yes({ sessionId: hard.id, care: "ease_off" })))?.line.reason).toBe("not_gentler");
  });

  it("tell_friend says nothing in incognito or with sharing off", async () => {
    await sql`update member set incognito = true where id = 'sophie'`;
    expect((await act(sql, yes({ action: "tell_friend", friendId: "marc" })))?.line.reason).toBe("incognito");
    await sql`update member set incognito = false, sharing = false where id = 'sophie'`;
    expect((await act(sql, yes({ action: "tell_friend", friendId: "marc" })))?.line.reason).toBe("sharing_off");
    expect(await rows("invitation")).toEqual([]);
  });

  it("check 10: undo restores the state before, inside its window only; a message never undoes", async () => {
    const before = await rows("booking");
    const booked = (await act(sql, yes({})))!.line;
    expect(booked.undoUntil).toBe("2026-12-04T15:00:00");
    const told = (await act(sql, yes({ action: "tell_friend", friendId: "lea" })))!.line;
    expect(await undo(sql, "sophie", told.id)).toBe("too_late");
    expect(await undo(sql, "sophie", booked.id)).toBe("done");
    expect(await rows("booking")).toEqual(before);
    expect((await listActions(sql, "sophie", "2026-12-31T00:00:00")).find((a) => a.id === booked.id)?.outcome).toBe("undone");
    expect(await undo(sql, "sophie", booked.id)).toBe("too_late");
    const again = (await act(sql, yes({})))!.line;
    setNow("2026-12-04T15:00:01");
    expect(await undo(sql, "sophie", again.id)).toBe("too_late");
  });

  it("the log route shows her lines newest first up to now, and the undo route frees the booking", async () => {
    const log = async () =>
      S.ActionLog.parse(await (await (await import("../app/api/members/[id]/actions/route.ts")).GET(get(), id("sophie"))).json());
    const undoRoute = async (actionId: string) =>
      (await import("../app/api/members/[id]/actions/[actionId]/undo/route.ts")).POST(post({}), {
        params: Promise.resolve({ id: "sophie", actionId }),
      });
    const booked = (await act(sql, yes({})))!.line;
    setNow("2026-12-02T12:30:00");
    const told = (await act(sql, yes({ action: "tell_friend", friendId: "lea" })))!.line;
    setNow("2026-12-02T12:26:00");
    expect((await log()).items.map((a) => a.id)).toEqual([booked.id]);
    setNow("2026-12-02T13:00:00");
    expect((await log()).items.map((a) => a.id)).toEqual([told.id, booked.id]);
    expect((await undoRoute("nope")).status).toBe(404);
    expect((await undoRoute(told.id)).status).toBe(409);
    const after = S.ActionLog.parse(await (await undoRoute(booked.id)).json());
    expect(after.items.find((a) => a.id === booked.id)).toMatchObject({ outcome: "undone", undoUntil: null });
    expect(after.items.find((a) => a.id === booked.id)?.text).toBe(say("logUndone", { line: booked.text }));
    expect(await rows("booking")).toEqual([]);
    expect((await undoRoute(booked.id)).status).toBe(409);
  });

  const thu = "c06-s1@2026-12-03";
  const fri = "c08-s3@2026-12-04";
  const swapping = (over: Partial<SwapInput> = {}): SwapInput => ({
    memberId: "sophie", from: thu, fromFriendId: "marc", to: fri, toFriendId: "lea", care: "ease_off", ...over,
  });

  it("step 2: the swap frees Thursday's swim, tells Marc, books Friday's Pilates, tells Léa, in fixed words", async () => {
    setNow("2026-12-02T13:50:00");
    await book(sql, "sophie", thu); // shortcut: the seed doesn't book Thursday yet (data card)
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    const res = S.AnswerResult.parse(await (await POST(post({ momentId: "mo-sophie-3", choice: "yes" }), id("sophie"))).json());
    expect(res.actions.map((a) => [a.action, a.outcome, a.sessionId])).toEqual([
      ["release_spot", "done", thu],
      ["tell_friend", "done", thu],
      ["book", "done", fri],
      ["tell_friend", "done", fri],
    ]);
    expect(res.booking?.sessionId).toBe(fri);
    expect((await rows("booking")).map((b) => b.session_id)).toEqual([fri]);
    const cards = (await rows("invitation")).map((c) => [c.for_member, c.text]).sort();
    expect(cards).toEqual([
      ["lea", say("tellFriendJoining", { member: "Sophie", activity: "Pilates", day: "Friday", start: "17:00" })],
      ["marc", say("tellFriendCantMake", { member: "Sophie", activity: "Swimming", day: "Thursday" })],
    ]);
    for (const [, text] of cards) expect(hasHealthWord(text)).toBe(false);
  });

  it("keeps the original booking and logs only the refusal if a replacement is denied", async () => {
    setNow("2026-12-02T13:50:00");
    await book(sql, "sophie", thu);
    const before = await rows("booking");
    await setMandate(sql, "sophie", "book", "never", null);
    try {
      const { POST } = await import("../app/api/members/[id]/answers/route.ts");
      const res = S.AnswerResult.parse(await (await POST(post({ momentId: "mo-sophie-3", choice: "yes" }), id("sophie"))).json());
      expect(res.booking).toBeNull();
      expect(res.actions).toMatchObject([{ action: "book", outcome: "refused", reason: "mandate_never", sessionId: fri }]);
      expect(res.message).toBe(res.actions[0]!.text);
      expect((await listActions(sql, "sophie", "2026-12-31T00:00:00")).map(a => a.id)).toEqual(res.actions.map(a => a.id));
      expect(await rows("booking")).toEqual(before);
      expect(await rows("invitation")).toEqual([]);
    } finally {
      await setMandate(sql, "sophie", "book", "ask", null);
    }
  });

  it("rolls back both bookings, notifications and receipts when the last notification fails", async () => {
    await book(sql, "sophie", thu);
    const before = await rows("booking");
    await sql`alter table invitation add constraint simulated_send_failure check (for_member <> 'lea')`;
    try {
      await expect(swap(sql, swapping())).rejects.toMatchObject({ code: "23514" });
      expect(await rows("booking")).toEqual(before);
      expect(await rows("invitation")).toEqual([]);
      expect(await listActions(sql, "sophie", "2026-12-31T00:00:00")).toEqual([]);
    } finally {
      await sql`alter table invitation drop constraint simulated_send_failure`;
    }
  });

  it("two simultaneous requests commit one swap and notify each friend once", async () => {
    await book(sql, "sophie", thu);
    const results = await Promise.all([swap(sql, swapping()), swap(sql, swapping())]);
    expect(results.map(r => r?.lines.length).sort()).toEqual([0, 4]);
    expect(results.every(r => r?.booking?.sessionId === fri)).toBe(true);
    expect((await rows("booking")).map(b => b.session_id)).toEqual([fri]);
    expect((await rows("invitation")).map(c => c.for_member).sort()).toEqual(["lea", "marc"]);
  });

  it("with nothing to free, the swap only books and tells; a red flag or a harder session stops it at the gate", async () => {
    expect((await swap(sql, swapping()))!.lines.map((a) => a.action)).toEqual(["book", "tell_friend"]);
    await sql`delete from booking`;
    await sql`delete from invitation`;
    await book(sql, "sophie", thu);
    const red = (await swap(sql, swapping({ care: "see_doctor" })))!;
    expect(red.lines.map((a) => [a.action, a.outcome, a.reason])).toEqual([["swap_gentler", "refused", "see_doctor"]]);
    const harder = (await swap(sql, swapping({ to: "c06-s2@2026-12-04" })))!;
    expect(harder.lines.map((a) => [a.action, a.reason])).toEqual([["swap_gentler", "not_gentler"]]);
    expect([(await rows("booking")).map((b) => b.session_id), await rows("invitation")]).toEqual([[thu], []]);
  });

  it("undoing a freed spot gives it back", async () => {
    setNow("2026-12-02T13:50:00");
    await book(sql, "sophie", thu);
    const before = await rows("booking");
    const freed = (await act(sql, yes({ action: "release_spot", sessionId: thu })))!.line;
    expect([freed.outcome, freed.undoUntil]).toEqual(["done", "2026-12-03T12:30:00"]);
    expect(await rows("booking")).toEqual([]);
    expect(await undo(sql, "sophie", freed.id)).toBe("done");
    expect((await rows("booking")).map((b) => b.session_id)).toEqual(before.map((b) => b.session_id));
    expect(await act(sql, yes({ action: "release_spot", sessionId: fri }))).toBeNull();
  });

  it("backing off: after she undoes two automatic bookings, the companion asks first again", async () => {
    await setMandate(sql, "sophie", "book", "auto", null);
    const auto = (sessionId: string) => act(sql, yes({ sessionId, origin: "standing", herYes: false }));
    const one = (await auto(fri))!.line;
    expect(one.outcome).toBe("done");
    expect(await undo(sql, "sophie", one.id)).toBe("done");
    const two = (await auto(fri))!.line;
    expect(await undo(sql, "sophie", two.id)).toBe("done");
    expect((await auto(fri))!.line.outcome).toBe("asked");
    await sql`delete from private_mandate`;
  });

  const sayIt = async (text: string) => {
    const res = await (await import("../app/api/members/[id]/say/route.ts")).POST(post({ text }), id("sophie"));
    return S.SayResult.parse(await res.json());
  };
  const logged = async () => (await listActions(sql, "sophie", "2026-12-31T00:00:00")).map((a) => [a.action, a.outcome, a.reason]);

  it("step 6: she asks for the interval run; refused as outside her plan, and the log says so", async () => {
    const run = await sayIt("Book me the interval run on Saturday");
    expect(run.actions.map((a) => [a.action, a.outcome, a.reason, a.sessionId])).toEqual([["book", "refused", "outside_plan", "c14-s2@2026-12-05"]]);
    expect(run.message).toBe(say("refused_outside_plan", { activity: "Running, intervals" }));
    expect([await logged(), await rows("booking")]).toEqual([[["book", "refused", "outside_plan"]], []]);
  });

  it("step 7: a red flag gets the doctor line, nothing booked, and the log shows that", async () => {
    const numb = await sayIt("My leg has gone numb, book me Pilates");
    expect([numb.level, numb.message, numb.help]).toEqual(["see_doctor", say("seeDoctor"), [say("doctorToday"), say("emergency")]]);
    expect([await logged(), await rows("booking")]).toEqual([[["propose", "refused", "see_doctor"]], []]);
  });

  it("an activity in her plan, asked for by day and time, is booked, and logged", async () => {
    const pilates = await sayIt("Can you book me Pilates on Friday at 12:30?");
    expect(pilates.actions.map((a) => [a.action, a.outcome, a.sessionId])).toEqual([["book", "done", "c20-s2@2026-12-04"]]);
    expect(pilates.message).toBe(say("logBooked", { activity: "Pilates", day: "Friday", start: "12:30" }));
    expect((await rows("booking")).map((b) => b.session_id)).toEqual(["c20-s2@2026-12-04"]);
    expect((await sayIt("thanks!")).actions).toEqual([]);
  });

  it("booking a session she already has is done, but leaves nothing to undo", async () => {
    await act(sql, yes({}));
    const twice = (await act(sql, yes({})))!.line;
    expect([twice.outcome, twice.undoUntil]).toEqual(["done", null]);
  });
});
