import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect, db } from "@base/db";
import { migrate, seed } from "../../../db/run.ts";
import { dueEvents } from "../src/server/move-together-triggers.ts";
import { dueMoments } from "../src/server/move-together-private.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_events_${process.pid}`;
const session = "c08-s2@2026-12-02";

describe.skipIf(!url)("companion moments from attendance, guest lists, and the weekly plan", () => {
  const sql = url ? connect(url, schema) : undefined!;
  const due = (to: string) => dueMoments(sql, "sophie", to);
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    await sql`delete from private_moment where source = 'app'`;
    await sql`delete from check_in where source = 'app'`;
    await sql`delete from pause`;
    await sql`update member set sharing = true, incognito = false`;
    await sql`update plan set weekly_dose = 1 where member_id = 'sophie'`;
  });
  afterAll(async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    await db().end();
    setNow(null);
  });

  it("a booking with no check-in earns neither a follow-up nor a completed week", async () => {
    await dueEvents(sql, "2026-12-02T12:30:00", "2026-12-02T14:00:00");
    const kinds = (await due("2026-12-02T14:00:00")).map(m => m.kind);
    expect(kinds).not.toContain("afterwards");
    expect(kinds).not.toContain("dose_reached");
  });

  it("follows up 30 minutes after an attended class and acknowledges the actual dose once, even on overlapping steps", async () => {
    await sql`insert into check_in (id, member_id, session_id, at, method)
      values ('attended', 'sophie', ${session}, '2026-12-02T12:31:00', 'qr')`;
    const from = "2026-12-02T12:30:00";
    const until = "2026-12-02T13:45:00";
    await dueEvents(sql, from, "2026-12-02T13:44:59");
    expect((await due(until)).some(m => m.kind === "afterwards")).toBe(false);
    await Promise.all([dueEvents(sql, from, until), dueEvents(sql, from, until)]);
    expect((await due(until)).filter(m => m.kind === "afterwards").map(m => m.session?.id)).toEqual([session]);
    const completion = (await due(until)).filter(m => m.kind === "dose_reached");
    expect(completion).toHaveLength(1);
    expect(completion[0]?.text).toContain("target of 1.");
  });

  it("offers a real sharing friend's session after their paused week, only while both members are eligible", async () => {
    await sql`update plan set weekly_dose = 3 where member_id = 'sophie'`;
    await sql`insert into pause (member_id, week, set_by) values ('lea', '2026-11-23', 'member')`;
    const from = "2026-12-03T08:35:00", until = "2026-12-03T09:00:00";
    await sql`update member set sharing = false where id = 'lea'`;
    await dueEvents(sql, from, until);
    expect((await due(until)).some(m => m.kind === "welcome_back")).toBe(false);
    await sql`update member set sharing = true where id = 'lea'`;
    await dueEvents(sql, from, until);
    expect((await due(until)).filter(m => m.kind === "welcome_back").map(m => [m.friendName, m.session?.id]))
      .toEqual([["Léa", "c01-s1@2026-12-05"]]);
  });
  it("checks in the evening before an actual future booking without changing that booking", async () => {
    const until = "2026-12-02T18:00:00";
    await dueEvents(sql, "2026-12-02T17:59:00", until);
    const reminder = (await due(until)).find(m => m.kind === "tomorrow");
    expect([reminder?.session?.id, reminder?.action, reminder?.feeling]).toEqual(["c06-s1@2026-12-03", null, true]);
  });

  it("offers a last shared session before the weekend and honors the member's choice to pause instead", async () => {
    await sql`update plan set weekly_dose = 3 where member_id = 'sophie'`;
    await sql`insert into booking (id, member_id, session_id, created_at)
      values ('friday-walk', 'marc', 'c01-s1@2026-12-05', '2026-12-03T08:00:00')`;
    const until = "2026-12-04T09:00:00";
    await dueEvents(sql, "2026-12-04T08:59:59", until);
    const m = (await due(until)).find(m => m.kind === "week_at_risk");
    expect([m?.friendName, m?.session?.id]).toEqual(["Marc", "c01-s1@2026-12-05"]);
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    setNow(until);
    const response = await POST(new Request("http://t/x", { method: "POST", body: JSON.stringify({ momentId: m!.id, choice: "pause_week" }) }),
      { params: Promise.resolve({ id: "sophie" }) });
    expect(response.status).toBe(201);
    const result = await response.json();
    expect(result.actions).toMatchObject([{ action: "pause_week", outcome: "done" }]);
    expect(await sql`select week from pause where member_id = 'sophie'`).toEqual([{ week: "2026-11-30" }]);
    expect(await sql`select 1 from booking where member_id = 'sophie' and session_id = 'c01-s1@2026-12-05'`).toHaveLength(0);
  });

});
