import { setNow } from "@base/core";
import { connect, db } from "@base/db";
import { SayResult } from "@base/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate, seed } from "../../../db/run.ts";
import { POST } from "../app/api/members/[id]/say/route.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_wellbeing_${process.pid}`;
describe.skipIf(!url)("private member-defined wellbeing goals through speech", () => {
  const sql = url ? connect(url, schema) : undefined!;
  const request = (text: string, id = "sophie", projector = false) => POST(new Request("http://test", {
    method: "POST", body: JSON.stringify({ text }), headers: projector ? { "x-move-together-surface": "projector" } : {},
  }), { params: Promise.resolve({ id }) });
  const say = async (text: string, id?: string) => SayResult.parse(await (await request(text, id)).json()).message;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    setNow("2026-12-02T10:00:00");
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    await db().end();
  });

  it("requires explicit consent, isolates members, and counts only explicit daily reports", async () => {
    await say("Could I set my mental goal to listen to my favourite song 3 days a week?");
    await say("Set my mental goal to listen to my favourite song 9 days a week");
    expect(await say("Show my wellbeing goals")).toContain("haven’t set");
    expect(await say("Set my mental goal to listen to my favourite song 3 days a week")).toMatch(/favourite song.*0 of 3/);
    await say("Set my social goal to call my sister 2 days a week");
    expect(await say("I might have completed my mental goal today")).not.toContain("counted today");
    const reports = await Promise.all([say("I completed my mental goal today"), say("I completed my mental goal today")]);
    expect(reports.sort().join(" ")).toMatch(/already counted/);
    expect(await say("Show my wellbeing goals")).toMatch(/favourite song.*1 of 3[\s\S]*call my sister.*0 of 2/);
    expect(await say("Show my wellbeing goals", "marc")).not.toContain("favourite song");
    expect((await request("Show my wellbeing goals", "sophie", true)).status).toBe(403);
    setNow("2026-12-03T10:00:00");
    expect(await say("I completed my mental goal today")).toContain("2 of 3");
    expect(await say("Set my mental goal to listen to my favourite song 4 days a week")).toContain("2 of 4");
    expect(await say("Set my mental goal to read a page 4 days a week")).toContain("0 of 4");
    await say("I completed my mental goal today");
    setNow("2026-12-07T10:00:00");
    expect(await say("What's my mental goal?")).toContain("0 of 4");
    await say("Remove my mental goal");
    expect(await say("Show my wellbeing goals")).not.toContain("read a page");
    expect(await say("I completed my mental goal today")).toContain("don’t have");
    setNow("2026-12-03T12:00:00");
    expect(await say("Set my mental goal to read a page 4 days a week")).toContain("0 of 4");
  });
});
