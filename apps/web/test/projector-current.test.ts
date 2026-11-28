// The club screen from the tables (spec 6, checks 1 to 3), against a real Postgres (TEST_DATABASE_URL), through the
// real route at the demo clock: the session it points at, who is in, and "showed up together" with the pair's streak
// and the group's Berries, on the seed's history (Sophie and Marc's two weeks) and phone-to-phone check-ins.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { ProjectorCurrent } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_projector_${process.pid}`;
const SOPHIE_CODE = "482193"; // her own code, on her Check in screen
const post = (data: unknown) => new Request("http://t/x", { method: "POST", body: JSON.stringify(data) });

describe.skipIf(!url)("GET /api/projector/current from the tables", () => {
  const sql = url ? connect(url, schema) : (undefined as never);
  const screen = async (t: string) => {
    setNow(t);
    const { GET } = await import("../app/api/projector/current/route.ts");
    return ProjectorCurrent.parse(await (await GET()).json());
  };
  const marcScansSophie = async (t: string) => {
    setNow(t);
    const { POST } = await import("../app/api/check-ins/route.ts");
    return (await POST(post({ memberId: "marc", method: "friend", code: SOPHIE_CODE }))).status;
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    process.env.DEMO_NOW = "2026-12-02T12:25:00"; // where a reset puts the clock, as on the day, so streaks are the demo week's
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:00:00");
    const { POST } = await import("../app/api/demo/reset/route.ts");
    await POST(); // the history's streaks (two weeks), and nothing the app wrote
    await sql`insert into booking (id, member_id, session_id, created_at) values ('bk-t', 'sophie', 'c08-s2@2026-12-02', '2026-12-02T12:26:00')`;
  });
  afterAll(async () => {
    delete process.env.DEMO_NOW;
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("points at the booked session before it opens, then shows who is in and who came together", async () => {
    const before = await screen("2026-12-02T11:00:00"); // Marc booked it; nothing is open yet
    expect([before.session?.id, before.session?.end, before.checkedIn, before.together, before.code, before.link])
      .toEqual(["c08-s2@2026-12-02", "13:15", [], null, null, null]);

    expect(await marcScansSophie("2026-12-02T12:27:00")).toBe(201);
    const p = await screen("2026-12-02T12:28:00");
    expect(p.checkedIn.map((c) => c.name).sort()).toEqual(["Marc", "Sophie"]);
    // Beat 2: their third week, and the group's Berries: 10 × 1.2 each.
    expect(p.together).toEqual({ names: expect.arrayContaining(["Marc", "Sophie"]), streakWeeks: 3, berries: 24 });
  });

  it("the clock going back hides the check-in again, and after the end there is nothing to show", async () => {
    await marcScansSophie("2026-12-02T12:27:00");
    expect((await screen("2026-12-02T12:20:00")).checkedIn).toEqual([]);
    expect((await screen("2026-12-02T13:30:00")).session).toBeNull();
  });

  it("a member in incognito or not sharing is not on the screen, and then nobody came together", async () => {
    await marcScansSophie("2026-12-02T12:27:00");
    await sql`update member set incognito = true where id = 'sophie'`;
    const p = await screen("2026-12-02T12:28:00");
    expect([p.checkedIn.map((c) => c.name), p.together]).toEqual([["Marc"], null]);
    await sql`update member set incognito = false, sharing = false where id = 'sophie'`;
    expect((await screen("2026-12-02T12:28:00")).together).toBeNull();
  });

  it("nothing about health in what the screen gets", async () => {
    await marcScansSophie("2026-12-02T12:27:00");
    const text = JSON.stringify(await screen("2026-12-02T12:28:00"));
    expect(text).not.toMatch(/plan|pain|reason|flag|health|injur|symptom|stiff|doctor/i);
  });
});
