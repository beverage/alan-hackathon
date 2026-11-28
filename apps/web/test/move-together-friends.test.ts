// Adding a friend by code against a real Postgres (TEST_DATABASE_URL): spec 3, check 7, and the demo reset.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { resetDemo } from "../src/server/demo-reset.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_friends_${process.pid}`;
const post = (data: unknown) => new Request("http://t/x", { method: "POST", body: JSON.stringify(data) });
const add = async (data: unknown) => (await import("../app/api/friendships/route.ts")).POST(post(data));

describe.skipIf(!url)("adding a friend by code", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const pairs = async () => (await sql`select a, b, source from friendship order by a, b`).map((r) => `${r.a}-${r.b}-${r.source}`);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:25:00");
    await sql`delete from friendship where source = 'app'`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("Marc types Léa's code: one pair for both, added today, and again is no second row", async () => {
    const first = await add({ a: "marc", code: "604218" });
    expect(first.status).toBe(201);
    expect(S.Friendship.parse(await first.json())).toEqual({ a: "lea", b: "marc", since: "2026-12-02" });
    expect((await add({ a: "lea", b: "marc" })).status).toBe(200);
    expect(await pairs()).toEqual(["lea-marc-app", "lea-sophie-history", "marc-sophie-history"]);
  });

  it("refuses her own code, an unknown code and a clinician's", async () => {
    expect((await add({ a: "marc", code: "315770" })).status).toBe(400);
    expect((await add({ a: "marc", code: "000000" })).status).toBe(404);
    expect((await add({ a: "marc", code: "900001" })).status).toBe(404);
    expect((await add({ a: "marc", code: "12" })).status).toBe(400);
    expect(await pairs()).toEqual(["lea-sophie-history", "marc-sophie-history"]);
  });

  it("the demo reset removes a pair added in the app and keeps the seeded ones", async () => {
    await add({ a: "marc", code: "604218" });
    await resetDemo(sql);
    expect(await pairs()).toEqual(["lea-sophie-history", "marc-sophie-history"]);
  });
});
