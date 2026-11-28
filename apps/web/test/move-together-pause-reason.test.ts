// Her reason for a paused week against a real Postgres (TEST_DATABASE_URL): spec 4, check 8, and the demo reset.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { resetDemo } from "../src/server/demo-reset.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_pause_reason_${process.pid}`;
const post = (data: unknown) => new Request("http://t/x", { method: "POST", body: JSON.stringify(data) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const setReason = async (id: string, data: unknown) =>
  (await import("../app/api/members/[id]/pause-reason/route.ts")).POST(post(data), params(id));
const read = async (id: string, q = "") =>
  (await import("../app/api/members/[id]/pause-reason/route.ts")).GET(new Request(`http://t/x${q}`), params(id));
const pause = async (data: unknown) => (await import("../app/api/pauses/route.ts")).POST(post(data));

describe.skipIf(!url)("a reason for a paused week", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const kept = async () => (await sql`select member_id, week, reason from private_pause_reason`).map((r) => `${r.member_id} ${r.week} ${r.reason}`);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:25:00");
    await sql`delete from private_pause_reason`;
    await sql`delete from pause where source = 'app'`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("needs the week paused first", async () => {
    expect((await setReason("sophie", { week: "2026-12-02", reason: "busy" })).status).toBe(404);
    expect(await kept()).toEqual([]);
  });

  it("keeps one reason per paused week, changes it, and No reason clears it", async () => {
    expect((await pause({ memberId: "sophie", week: "2026-12-02" })).status).toBe(201);
    const first = await setReason("sophie", { week: "2026-12-02", reason: "busy" });
    expect(first.status).toBe(200);
    expect(S.PauseReasonSet.parse(await first.json())).toEqual({ memberId: "sophie", week: "2026-11-30", reason: "busy" });
    await setReason("sophie", { week: "2026-12-01", reason: "no_time" }); // any day of the week
    expect(await kept()).toEqual(["sophie 2026-11-30 no_time"]);
    expect((await setReason("sophie", { week: "2026-12-02", reason: null })).status).toBe(200);
    expect(await kept()).toEqual([]);
  });

  it("refuses a reason outside the list, and the pause itself still carries none", async () => {
    await pause({ memberId: "sophie", week: "2026-12-02" });
    expect((await setReason("sophie", { week: "2026-12-02", reason: "knee pain" })).status).toBe(400);
    await setReason("sophie", { week: "2026-12-02", reason: "pain" });
    const again = await pause({ memberId: "sophie", week: "2026-12-02" });
    expect(Object.keys(await again.json()).sort()).toEqual(["memberId", "setBy", "week"]);
  });

  it("reads the week back for her Profile: not paused, paused, then her reason", async () => {
    const week = async (q = "") => S.WeekPause.parse(await (await read("sophie", q)).json());
    expect(await week()).toEqual({ memberId: "sophie", week: "2026-11-30", paused: false, reason: null });
    await pause({ memberId: "sophie", week: "2026-12-02" });
    expect((await week()).paused).toBe(true);
    await setReason("sophie", { week: "2026-12-02", reason: "weather" });
    expect(await week("?week=2026-12-06")).toEqual({ memberId: "sophie", week: "2026-11-30", paused: true, reason: "weather" });
    expect(await week("?week=2026-12-07")).toEqual({ memberId: "sophie", week: "2026-12-07", paused: false, reason: null });
    expect((await read("sophie", "?week=soon")).status).toBe(400);
  });

  it("the demo reset removes it", async () => {
    await pause({ memberId: "sophie", week: "2026-12-02" });
    await setReason("sophie", { week: "2026-12-02", reason: "away" });
    await resetDemo(sql);
    expect(await kept()).toEqual([]);
  });
});
