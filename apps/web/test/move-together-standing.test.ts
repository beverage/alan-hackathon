// Standing bookings against a real Postgres (TEST_DATABASE_URL): the mandate route, demo steps 4 and 5 through the
// answers route and the demo clock, and backing off (companion.md, section 12, check 12).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { now, setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { seedMomentFixtures } from "../../../packs/move-together/seed.ts";
import { migrate, seed } from "../../../db/run.ts";
import { act, undo } from "../src/server/move-together-act.ts";
import { MANDATE_DEFAULTS } from "../src/server/move-together-delegate.ts";
import { clearPrivate, listActions, mandateLevel } from "../src/server/move-together-private.ts";
import { say } from "../src/server/move-together-words.ts";
import actions from "@packs/move-together/fixtures/actions.json" with { type: "json" };

const url = process.env.TEST_DATABASE_URL;
const schema = `t_standing_${process.pid}`;
const post = (data: unknown, method = "POST") =>
  new Request("http://t/x", { method, headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
const get = () => new Request("http://t/x");
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const NEXT_WED = "c08-s2@2026-12-09";

describe.skipIf(!url)("move-together standing bookings", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const mandate = async () => {
    const { GET } = await import("../app/api/members/[id]/mandate/route.ts");
    return S.Mandate.parse(await (await GET(get(), id("sophie"))).json()).entries;
  };
  const book = async () => (await mandate()).find((e) => e.action === "book")!;
  const step = async (to: string) => {
    const { POST } = await import("../app/api/demo/clock/route.ts");
    return S.DemoClock.parse(await (await POST(post({ now: to }))).json());
  };
  const offerYes = async () => {
    setNow("2026-12-08T09:00:00");
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    return S.AnswerResult.parse(await (await POST(post({ momentId: "mo-sophie-5", choice: "yes" }), id("sophie"))).json());
  };
  const bookings = async () => (await sql<{ session_id: string }[]>`select session_id from booking where member_id = 'sophie'`).map((b) => b.session_id);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    await seedMomentFixtures(sql, true);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:25:00");
    for (const t of ["booking", "check_in", "invitation", "private_action", "private_mandate", "private_memory", "private_answer", "demo_clock"])
      await sql`delete from ${sql(t)}`;
    await sql`update member set incognito = false, sharing = true`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("the mandate starts at the defaults, and a standing booking reads as a fixed sentence", async () => {
    expect(await mandate()).toEqual(MANDATE_DEFAULTS);
    const { PATCH } = await import("../app/api/members/[id]/mandate/route.ts");
    const set = await PATCH(post({ action: "book", level: "auto", standing: { patternId: "c08-s2", friendId: "marc" } }, "PATCH"), id("sophie"));
    expect(S.Mandate.parse(await set.json()).entries.find((e) => e.action === "book")).toEqual({
      action: "book", level: "auto", canRaise: true,
      standing: { patternId: "c08-s2", friendId: "marc", label: say("standingLabel", { day: "Wednesday", activity: "Pilates", start: "12:30", friend: "Marc" }) },
    });
    expect((await PATCH(post({ action: "spend_berries", level: "auto" }, "PATCH"), id("sophie"))).status).toBe(403);
    expect((await PATCH(post({ action: "book", level: "auto", standing: { patternId: "nope", friendId: null } }, "PATCH"), id("sophie"))).status).toBe(404);
    await PATCH(post({ action: "book", level: "ask" }, "PATCH"), id("sophie"));
    expect(await book()).toMatchObject({ level: "ask", standing: null });
  });

  it("step 4: a yes to the offer sets book to auto for Wednesday Pilates with Marc", async () => {
    const r = await offerYes();
    expect(r.message).toBe(say("standingSet", { activity: "Wednesday Pilates", friend: "Marc" }));
    expect(await book()).toMatchObject({ level: "auto", standing: { patternId: "c08-s2", friendId: "marc" } });
    expect(await bookings()).toEqual([]); // nothing booked yet: that waits for 24 hours before
  });

  it("step 5: at 24 hours before, the clock's step books it, tells Marc, and logs it with an undo until 10:30", async () => {
    await offerYes();
    await step("2026-12-08T12:29:00");
    expect(await bookings()).toEqual([]);
    expect((await step("2026-12-08T12:30:00")).now).toBe("2026-12-08T12:30:00");
    expect(await bookings()).toEqual([NEXT_WED]);
    const log = await listActions(sql, "sophie", now());
    const expected = actions.items.filter((l) => l.origin === "standing");
    // Both lines carry the same time, so compare them sorted by action.
    const shape = (l: S.AgentAction) => [l.action, l.origin, l.outcome, l.text, l.sessionId, l.at, l.undoUntil];
    const byAction = (a: unknown[], b: unknown[]) => String(a[0]).localeCompare(String(b[0]));
    expect(log.map(shape).sort(byAction)).toEqual(expected.map((l) => shape(S.AgentAction.parse(l))).sort(byAction));
    const [card] = await sql`select * from invitation where for_member = 'marc'`;
    expect(card).toMatchObject({ about_member: "sophie", session_id: NEXT_WED });
    // The same step again, or a later one, books nothing more.
    await step("2026-12-08T12:30:00");
    await step("2026-12-08T18:00:00");
    expect((await listActions(sql, "sophie", now())).length).toBe(2);
  });

  it.each(["sophie", "marc"])("pausing %s skips the shared standing booking and preserves the mandate", async memberId => {
    await offerYes();
    await sql`insert into pause (member_id, week, set_by) values (${memberId}, '2026-12-07', 'member')`;
    try {
      await step("2026-12-08T12:30:00");
      expect(await bookings()).toEqual([]);
      expect(await listActions(sql, "sophie", now())).toEqual([]);
      expect(await book()).toMatchObject({ level: "auto" });
      const manual = await import("../src/server/move-together-bookings.ts");
      expect(await manual.createBooking(sql, { memberId: "sophie", sessionId: NEXT_WED })).toMatchObject({ created: true });
      await step("2026-12-09T13:45:00");
      expect(await bookings()).toEqual([NEXT_WED]);
    } finally {
      await sql`delete from pause where member_id = ${memberId} and week = '2026-12-07'`;
    }
  });

  it("a jump past the session start cannot place a late automatic booking", async () => {
    await offerYes();
    await step("2026-12-09T12:30:00");
    expect(await bookings()).toEqual([]);
  });

  it("a booking she undid is never made again", async () => {
    await offerYes();
    await step("2026-12-08T12:30:00");
    const [made] = (await listActions(sql, "sophie", now())).filter((l) => l.action === "book");
    setNow("2026-12-08T13:00:00");
    expect(await undo(sql, "sophie", made!.id)).toBe("done");
    await step("2026-12-08T20:00:00");
    expect(await bookings()).toEqual([]);
  });

  it("booked and she didn't check in: back to ask first, with no word to her; checked in, it stays", async () => {
    await offerYes();
    await step("2026-12-08T12:30:00");
    await step("2026-12-09T14:00:00"); // the session ended at 13:15
    expect(await book()).toMatchObject({ level: "ask", standing: null });
    expect((await listActions(sql, "sophie", now())).length).toBe(2);

    for (const t of ["booking", "invitation", "private_action", "private_mandate", "demo_clock"]) await sql`delete from ${sql(t)}`;
    await offerYes();
    await step("2026-12-08T12:30:00");
    await sql`insert into check_in (id, member_id, session_id, at, method) values ('ci-1', 'sophie', ${NEXT_WED}, '2026-12-09T12:25:00', 'code')`;
    await step("2026-12-09T14:00:00");
    expect(await book()).toMatchObject({ level: "auto", standing: { patternId: "c08-s2" } });
  });

  it("the standing booking covers its own pattern only, and nothing happens on its own in incognito", async () => {
    await offerYes();
    expect(await mandateLevel(sql, "sophie", "book", "c08-s2")).toBe("auto");
    expect(await mandateLevel(sql, "sophie", "book", "c08-s3")).toBe("ask");
    const other = await act(sql, { memberId: "sophie", action: "book", sessionId: "c08-s3@2026-12-11", origin: "standing", herYes: false, care: "carry_on" });
    expect(other?.line.outcome).toBe("asked");

    await sql`update member set incognito = true where id = 'sophie'`;
    await step("2026-12-08T12:30:00");
    expect(await bookings()).toEqual([]);
    expect((await listActions(sql, "sophie", now())).find((l) => l.sessionId === NEXT_WED)?.reason).toBe("incognito");
  });

  it("the demo reset clears the mandate", async () => {
    await offerYes();
    await clearPrivate(sql);
    expect(await mandate()).toEqual(MANDATE_DEFAULTS);
  });
});
