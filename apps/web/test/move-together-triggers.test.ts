import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@base/db";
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
    expect(completion[0]?.text).toContain("1 session");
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
});
