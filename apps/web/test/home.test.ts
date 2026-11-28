// Home against a real Postgres (TEST_DATABASE_URL): every number from the tables, and the same as Profile's.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_home_${process.pid}`;
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const get = () => new Request("http://t/x");

describe.skipIf(!url)("move-together home", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const homeOf = async (m: string) => (await import("../app/api/members/[id]/home/route.ts")).GET(get(), id(m));
  const profileOf = async (m: string) =>
    S.Profile.parse(await (await (await import("../app/api/members/[id]/profile/route.ts")).GET(get(), id(m))).json());

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T13:45:00");
    await sql`delete from check_in`;
    await sql`delete from ledger_entry`;
    await sql`update pair_streak set weeks = 0, multiplier = 1, paused = false`;
    await sql`update member set sharing = true, incognito = false`;
    await sql`update plan set status = 'approved'`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("says what Profile says: Berries and each friend's streak, after a check-in together", async () => {
    const session = "c08-s2@2026-12-02";
    await sql`insert into check_in (id, member_id, session_id, at, method) values
      ('ci-s', 'sophie', ${session}, '2026-12-02T12:31:00', 'code'), ('ci-m', 'marc', ${session}, '2026-12-02T12:29:00', 'code')`;
    await sql`insert into ledger_entry (id, member_id, kind, session_id, base, multiplier, amount, at) values
      ('le-1', 'sophie', 'together', ${session}, 10, 1.2, 22, '2026-12-02T12:31:00')`;
    await sql`update pair_streak set weeks = 3, multiplier = 1.3 where a = 'marc' and b = 'sophie'`;
    await sql`update pair_streak set paused = true where a = 'lea' and b = 'sophie'`;

    const h = S.MemberHome.parse(await (await homeOf("sophie")).json());
    const p = await profileOf("sophie");
    expect(h.berries).toBe(22);
    expect(h.berries).toBe(p.berries);
    expect(h.friends).toEqual(p.friends.map(({ sessionsTogether: _, ...f }) => f));
    expect(h.friends).toEqual([
      { id: "lea", name: "Léa", streakWeeks: 0, multiplier: 1, paused: true },
      { id: "marc", name: "Marc", streakWeeks: 3, multiplier: 1.3, paused: false },
    ]);
    expect(h.now).toBe("2026-12-02T13:45:00");
  });

  it("her plan this week: the dose, check-ins from Monday up to now, and not personalised before approval", async () => {
    const at = async () => S.MemberHome.parse(await (await homeOf("sophie")).json()).plan;
    await sql`insert into check_in (id, member_id, session_id, at, method)
      select 'ci-' || n, 'sophie', id, t, 'code' from (values
        (1, '2026-11-29T10:00:00'), (2, '2026-11-30T18:00:00'), (3, '2026-12-02T12:31:00'), (4, '2026-12-03T10:00:00')
      ) v(n, t), lateral (select id from session_instance order by id offset n limit 1) s`;
    expect(await at()).toMatchObject({ status: "approved", doneThisWeek: 2, personalised: true }); // not Sunday's, not Thursday's
    await sql`update plan set status = 'draft'`;
    expect(await at()).toMatchObject({ status: "draft", personalised: false });
  });

  it("labels only her confirmed check-ins and her next active booking in this goal week, as of the clock", async () => {
    await sql`delete from booking where member_id in ('sophie', 'marc')`;
    await sql`insert into session_instance (id, activity, name, area, date, start, duration_min, price_eur, spots_left)
      select 'goal-' || n, 'walking', 'Park', 'Central', d, t, 30, 0, 8
      from (values ('past','2026-11-29','10:00'), ('mon','2026-11-30','10:00'), ('wed','2026-12-02','09:00'),
        ('friend','2026-12-02','14:15'), ('later','2026-12-02','16:00'), ('thu','2026-12-03','17:00'),
        ('future-entry','2026-12-02','14:00'), ('next-week','2026-12-07','09:00')) x(n,d,t)`;
    await sql`insert into check_in (id, member_id, session_id, at, method, shared) values
      ('past','sophie','goal-past','2026-11-29T10:00:00','code',false),
      ('mine','sophie','goal-mon','2026-11-30T10:00:00','code',false),
      ('friend-ci','marc','goal-wed','2026-12-02T09:00:00','code',true),
      ('future-ci','sophie','goal-thu','2026-12-03T17:00:00','code',true)`;
    await sql`insert into booking (id, member_id, session_id, created_at) values
      ('friend-b','marc','goal-friend','2026-11-30T01:00:00'),
      ('too-late','sophie','goal-future-entry','2026-12-02T15:00:00'),
      ('started','sophie','goal-wed','2026-11-30T01:00:00'),
      ('mine-b','sophie','goal-later','2026-12-02T08:00:00'),
      ('next-week','sophie','goal-next-week','2026-11-30T01:00:00')`;
    const read = async () => S.MemberHome.parse(await (await homeOf("sophie")).json()).plan;
    expect(await read()).toMatchObject({ doneThisWeek: 1, completedSessions: [{ date: "2026-11-30", activity: "Walking" }],
      nextBooking: { date: "2026-12-02", activity: "Walking", start: "16:00" } });
    setNow("2026-12-02T16:00:00");
    expect((await read())?.nextBooking).toBeNull();
    await sql`update plan set status = 'draft' where member_id = 'sophie'`;
    const draft = await read();
    expect(draft).not.toHaveProperty("completedSessions");
    expect(draft).not.toHaveProperty("nextBooking");
  });

  it("Marc has no plan yet; an incognito friend is left out; an unknown member is 404", async () => {
    await sql`update member set incognito = true where id = 'lea'`;
    const marc = S.MemberHome.parse(await (await homeOf("marc")).json());
    expect(marc.plan).toBeNull();
    expect(marc.friends.map((f) => f.id)).toEqual(["sophie"]);
    expect(S.MemberHome.parse(await (await homeOf("sophie")).json()).friends.map((f) => f.id)).toEqual(["marc"]);
    expect((await homeOf("nobody")).status).toBe(404);
  });
});
