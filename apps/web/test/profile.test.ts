// Profile and sharing against a real Postgres (TEST_DATABASE_URL): spec 3, checks 6 and 8, through the routes.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_profile_${process.pid}`;
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const patch = (data: unknown) => new Request("http://t/x", { method: "PATCH", body: JSON.stringify(data) });
const get = () => new Request("http://t/x");

describe.skipIf(!url)("move-together profile and sharing", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const profileOf = async (m: string) => {
    const { GET } = await import("../app/api/members/[id]/profile/route.ts");
    return S.Profile.parse(await (await GET(get(), id(m))).json());
  };
  const share = async (m: string, body: unknown) => {
    const { PATCH } = await import("../app/api/members/[id]/sharing/route.ts");
    return PATCH(patch(body), id(m));
  };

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
    await sql`update member set sharing = true, nudge_friends = false, incognito = false`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("check 6: the numbers change after a check-in with Marc", async () => {
    const before = await profileOf("sophie");
    expect(before).toMatchObject({ berries: 0, sessionsThisMonth: 0, bestStreak: 0 });
    expect(before.friends.map((f) => [f.id, f.sessionsTogether])).toEqual([["lea", 0], ["marc", 0]]);

    const session = "c08-s2@2026-12-02";
    await sql`insert into check_in (id, member_id, session_id, at, method) values
      ('ci-s', 'sophie', ${session}, '2026-12-02T12:31:00', 'code'), ('ci-m', 'marc', ${session}, '2026-12-02T12:29:00', 'code')`;
    // Last month's check-in counts for Berries and together, not for "this month".
    await sql`insert into check_in (id, member_id, session_id, at, method)
      select 'ci-old', 'sophie', id, '2026-11-20T10:00:00', 'history' from session_instance where id <> ${session} limit 1`;
    await sql`insert into ledger_entry (id, member_id, kind, session_id, base, multiplier, amount, at) values
      ('le-1', 'sophie', 'together', ${session}, 10, 1.2, 22, '2026-12-02T12:31:00'),
      ('le-2', 'sophie', 'spend', null, 5, 1, -5, '2026-12-02T13:00:00')`;
    await sql`update pair_streak set weeks = 2, multiplier = 1.2 where a = 'marc' and b = 'sophie'`;

    const after = await profileOf("sophie");
    expect(after).toMatchObject({ berries: 17, sessionsThisMonth: 1, bestStreak: 2, code: "482193" });
    expect(after.member).toEqual({ id: "sophie", name: "Sophie", role: "member", sharing: true, nudgeFriends: false, incognito: false });
    expect(after.friends.find((f) => f.id === "marc")).toEqual({
      id: "marc", name: "Marc", streakWeeks: 2, multiplier: 1.2, paused: false, sessionsTogether: 1,
    });
  });

  it("check 8: a friend with sharing off or in incognito shows no status; the switches persist", async () => {
    const res = await share("marc", { sharing: false });
    expect(S.Member.parse(await res.json())).toMatchObject({ id: "marc", sharing: false, nudgeFriends: false, incognito: false });
    expect((await profileOf("sophie")).friends.map((f) => f.id)).toEqual(["lea"]);

    await share("lea", { incognito: true, nudgeFriends: true });
    expect((await profileOf("sophie")).friends).toEqual([]);
    expect((await profileOf("lea")).member).toMatchObject({ sharing: true, nudgeFriends: true, incognito: true });
  });

  it("an unknown member is a 404, a bad body a 400", async () => {
    const { GET } = await import("../app/api/members/[id]/profile/route.ts");
    expect((await GET(get(), id("nobody"))).status).toBe(404);
    expect((await share("nobody", { sharing: false })).status).toBe(404);
    expect((await share("sophie", { sharing: "no" })).status).toBe(400);
  });
});
