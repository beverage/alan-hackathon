// POST /api/pauses through the real route and a real Postgres (TEST_DATABASE_URL), and its one effect: no invitations
// for her in a week she paused.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_pause_${process.pid}`;

describe.skipIf(!url)("POST /api/pauses", () => {
  const sql = url ? connect(url, schema) : (undefined as never);
  const post = (data: unknown) => new Request("http://t", { method: "POST", body: JSON.stringify(data) });
  const pause = async (memberId: string, week: string) => {
    const res = await (await import("../app/api/pauses/route.ts")).POST(post({ memberId, week }));
    return { status: res.status, body: await res.json() };
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T09:00:00");
    for (const t of ["pause", "invitation", "booking"]) await sql`delete from ${sql(t)}`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("pauses the week holding the day she gave, once", async () => {
    expect(await pause("sophie", "2026-12-03")).toEqual({ status: 201, body: { memberId: "sophie", week: "2026-11-30", setBy: "member" } });
    expect((await pause("sophie", "2026-11-30")).status).toBe(200);
    expect(await sql`select member_id, week, set_by, source from pause`).toEqual([
      { member_id: "sophie", week: "2026-11-30", set_by: "member", source: "app" },
    ]);
    expect((await pause("sophie", "2026-12-09")).status).toBe(201); // next week is fine too
  });

  it("refuses a week already over, and an unknown member", async () => {
    expect(await pause("sophie", "2026-11-29")).toEqual({ status: 409, body: { error: "That week is over." } });
    expect((await pause("nobody", "2026-12-02")).status).toBe(404);
  });

  it("no invitation for her in a week she paused; her friends still get theirs", async () => {
    await pause("marc", "2026-12-02");
    const { POST } = await import("../app/api/bookings/route.ts");
    expect((await POST(post({ memberId: "sophie", sessionId: "c08-s2@2026-12-02" }))).status).toBe(201);
    expect((await sql`select for_member from invitation order by for_member`).map((r) => r.for_member)).toEqual(["lea"]);
  });
});
