// Pair streaks from check-ins, on a real Postgres (TEST_DATABASE_URL): spec 4, checks 4 and 5, through the demo reset,
// the check-in route and the demo clock. History: Sophie and Marc met the two weeks before the demo week (the seed's,
// fixtures/history.json); Sophie and Léa met once, three weeks before (added here), so they're paused.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_streak_${process.pid}`;
const PILATES = "c08-s2@2026-12-02";

describe.skipIf(!url)("pair streaks", () => {
  const sql = url ? connect(url, schema) : (undefined as never);
  const post = (body?: unknown) => new Request("http://t", { method: "POST", body: body === undefined ? undefined : JSON.stringify(body) });
  const streaks = async () =>
    Object.fromEntries((await sql`select a, b, weeks, multiplier::float as multiplier, paused, last_week_met from pair_streak`)
      .map((r) => [`${r.a}-${r.b}`, { weeks: r.weeks, multiplier: r.multiplier, paused: r.paused, lastWeekMet: r.last_week_met }]));
  const reset = async () => (await import("../app/api/demo/reset/route.ts")).POST();
  const clock = async (now: string) => (await import("../app/api/demo/clock/route.ts")).POST(post({ now }));
  const checkIn = async (memberId: string) => {
    await sql`insert into booking (id, member_id, session_id, created_at) values (${`bk-${memberId}`}, ${memberId}, ${PILATES}, '2026-12-01T10:00:00')`;
    const { POST } = await import("../app/api/check-ins/route.ts");
    return (await POST(post({ memberId, method: "qr", sessionId: PILATES }))).json();
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    process.env.DEMO_NOW = "2026-12-02T12:25:00"; // where a reset puts the clock, as on the day
    await migrate(sql, schema);
    await seed(sql);
    await sql`delete from booking`; // the seed books Marc on this Pilates for demo step 1; checkIn() books it fresh
    for (const date of ["2026-11-11", "2026-11-18", "2026-11-25"])
      await sql`insert into session_instance (id, pattern_id, club_id, activity, name, area, date, start, duration_min, price_eur, spots_left)
        select ${`c08-s2@${date}`}, pattern_id, club_id, activity, name, area, ${date}, start, duration_min, price_eur, spots_left
        from session_instance where id = ${PILATES} on conflict (id) do nothing`;
    const history = [["sophie", "2026-11-18"], ["marc", "2026-11-18"], ["sophie", "2026-11-25"], ["marc", "2026-11-25"], ["sophie", "2026-11-11"], ["lea", "2026-11-11"]];
    for (const [m, date] of history)
      await sql`insert into check_in (id, member_id, session_id, at, method, source)
        values (${`ci-h-${m}-${date}`}, ${m}, ${`c08-s2@${date}`}, ${`${date}T12:31:00`}, 'history', 'history')
        on conflict (member_id, session_id) do nothing`; // the seed has Sophie and Marc's already
  });
  afterAll(async () => {
    delete process.env.DEMO_NOW;
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("the demo reset works the streaks out from the history alone", async () => {
    await reset();
    expect(await streaks()).toEqual({
      "marc-sophie": { weeks: 2, multiplier: 1.2, paused: false, lastWeekMet: "2026-11-23" },
      "lea-sophie": { weeks: 1, multiplier: 1.1, paused: true, lastWeekMet: "2026-11-09" },
    });
  });

  it("a session pays the start-of-week multiplier; the week's turn adds 0.1, and sharing off counts as not meeting", async () => {
    await reset();
    await clock("2026-12-02T12:20:00");
    await checkIn("sophie");
    expect((await checkIn("marc")).berries).toMatchObject({ multiplier: 1.2, amount: 12 });
    await sql`update member set sharing = false where id = 'lea'`;
    await checkIn("lea");
    await sql`update member set sharing = true where id = 'lea'`;
    expect((await streaks())["marc-sophie"].weeks).toBe(2); // nothing moves until the week turns

    await clock("2026-12-07T09:00:00");
    expect(await streaks()).toEqual({
      "marc-sophie": { weeks: 3, multiplier: 1.3, paused: false, lastWeekMet: "2026-11-30" },
      "lea-sophie": { weeks: 1, multiplier: 1.1, paused: true, lastWeekMet: "2026-11-09" },
    });

    await reset(); // the demo's check-ins go, the history stays
    expect((await streaks())["marc-sophie"]).toMatchObject({ weeks: 2, multiplier: 1.2 });
  });

  it("a friendship that's gone takes its streak with it", async () => {
    await sql`insert into friendship (a, b, since) values ('lea', 'marc', '2026-12-02')`;
    await clock("2026-12-02T13:00:00");
    expect(Object.keys(await streaks()).sort()).toEqual(["lea-marc", "lea-sophie", "marc-sophie"]);
    await sql`delete from friendship where a = 'lea' and b = 'marc'`;
    await clock("2026-12-02T13:05:00");
    expect(Object.keys(await streaks()).sort()).toEqual(["lea-sophie", "marc-sophie"]);
  });
});
