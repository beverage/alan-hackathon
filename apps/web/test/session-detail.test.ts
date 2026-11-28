// One session's details through the route and a real Postgres (TEST_DATABASE_URL), on the seeded demo week: before
// she books, after the check-in, and the three reasons it can't be booked. Also: a feed post names its session.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { say } from "../src/server/move-together-words.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_detail_${process.pid}`;
const PILATES = "c08-s2@2026-12-02"; // Wednesday 12:30, in Sophie's plan

describe.skipIf(!url)("GET /api/members/:id/sessions/:sessionId", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const get = async (member: string, sessionId: string) => {
    const { GET } = await import("../app/api/members/[id]/sessions/[sessionId]/route.ts");
    return GET(new Request("http://t/x"), { params: Promise.resolve({ id: member, sessionId }) });
  };
  const detail = async (sessionId = PILATES) => S.SessionDetail.parse(await (await get("sophie", sessionId)).json());

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    await sql`update pair_streak set multiplier = 1.2 where a = 'marc' and b = 'sophie'`;
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:00:00");
    for (const t of ["booking", "check_in", "ledger_entry", "invitation", "private_answer"]) await sql`delete from ${sql(t)}`;
    await sql`insert into booking (id, member_id, session_id, created_at) values ('bk-m', 'marc', ${PILATES}, '2026-12-02T09:40:00')`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("before she books: who's going, the Berries to expect, the price, nothing blocked", async () => {
    const d = await detail();
    expect(d).toMatchObject({
      activity: "Pilates", booked: false, blocked: null, checkedInAt: null, together: [], earned: null,
      friendsGoing: ["Marc"], expected: { amount: 12, formula: say("berriesWithFriend", { multiplier: "1.2", friend: "Marc" }) },
      price: say("pricePaidAtClub", { price: 12 }),
    });
    expect(d.session).toMatchObject({ id: PILATES, start: "12:30" });
    expect(d.privateReason).toEqual(expect.any(String)); // her plan's reason for Pilates
    setNow("2026-12-02T09:00:00"); // Marc books at 09:40: the clock isn't there yet
    expect(await detail()).toMatchObject({ friendsGoing: [], expected: { amount: 10 } });
  });

  it("after the check-in: when, who she showed up with and what it paid", async () => {
    await sql`insert into booking (id, member_id, session_id, created_at) values ('bk-s', 'sophie', ${PILATES}, '2026-12-02T12:26:00')`;
    await sql`insert into check_in (id, member_id, session_id, at, method) values
      ('ci-s', 'sophie', ${PILATES}, '2026-12-02T12:31:00', 'friend'), ('ci-m', 'marc', ${PILATES}, '2026-12-02T12:31:00', 'friend')`;
    await sql`insert into ledger_entry (id, member_id, kind, session_id, base, multiplier, amount, at) values
      ('le-s', 'sophie', 'together', ${PILATES}, 10, 1.2, 12, '2026-12-02T12:31:00')`;
    expect(await detail()).toMatchObject({ booked: true, checkedInAt: null, earned: null }); // the clock isn't there yet
    setNow("2026-12-02T13:45:00");
    expect(await detail()).toMatchObject({ booked: true, blocked: null, checkedInAt: "2026-12-02T12:31:00", together: ["Marc"], earned: 12 });
    await sql`update member set incognito = true where id = 'marc'`;
    expect((await detail()).together).toEqual([]); // a friend who stopped sharing is no longer named
    await sql`update member set incognito = false where id = 'marc'`;
  });

  it("can't be booked once started, outside her plan, or when she should see a doctor: each with its fixed sentence", async () => {
    setNow("2026-12-02T12:30:00");
    expect((await detail()).blocked).toBe(say("sessionStarted"));

    setNow("2026-12-02T12:00:00");
    const [other] = await sql<{ id: string; label: string }[]>`
      select si.id, t.label from session_instance si join activity_type t on t.id = si.activity
      where si.date = '2026-12-03' and not exists (select 1 from plan p where p.member_id = 'sophie' and p.status = 'approved'
        and p.activity_types @> jsonb_build_array(jsonb_build_object('activityId', si.activity))) limit 1`;
    expect((await detail(other!.id)).blocked).toBe(say("refused_outside_plan", { activity: other!.label }));

    await sql`insert into private_answer (id, member_id, moment_id, kind, choice, words, level, at)
      values ('an-doc', 'sophie', 'mo-sophie-2', 'afterwards', 'fine', '', 'see_doctor', '2026-12-01T20:00:00')`;
    expect((await detail()).blocked).toBe(say("refused_see_doctor"));
  });

  it("404 for a session or a member that doesn't exist", async () => {
    expect((await get("sophie", "nope")).status).toBe(404);
    expect((await get("nobody", PILATES)).status).toBe(404);
  });

  it("a feed post about a session names it, so the phone can open this page", async () => {
    const { GET } = await import("../app/api/members/[id]/feed/route.ts");
    const feed = S.Feed.parse(await (await GET(new Request("http://t/x"), { params: Promise.resolve({ id: "sophie" }) })).json());
    expect(feed.items.find((i) => i.kind === "booked")).toMatchObject({ actorName: "Marc", sessionId: PILATES });
  });
});
