import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, db } from "@base/db";
import { setNow } from "@base/core";
import { migrate, seed } from "../../../db/run.ts";
import { PATCH } from "../app/api/plans/[id]/route.ts";
import { POST } from "../app/api/plans/[id]/approve/route.ts";
import { GET } from "../app/api/clinician/members/[id]/route.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_plan_routes_${process.pid}`;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const request = (data: unknown) => new Request("http://test", { method: "POST", body: JSON.stringify(data) });

describe.skipIf(!url)("clinician plan routes", () => {
  const sql = url ? connect(url, schema) : undefined!;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    await sql`update plan set status = 'draft', approved_at = null, approved_by = null where id = 'plan-sophie'`;
  });
  afterAll(async () => {
    setNow(null);
    await db().end();
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
  });

  it("persists draft edits, validates choices and clinician, and preserves the first approval on retry", async () => {
    const plan = ctx("plan-sophie");
    expect((await PATCH(request({ activityIds: ["unknown"] }), plan)).status).toBe(400);
    expect((await PATCH(request({ weeklyDose: 2, activityIds: ["pilates"] }), plan)).status).toBe(200);
    const read = () => GET(new Request("http://test"), ctx("sophie")).then((r) => r.json());
    expect((await read()).plan).toMatchObject({ weeklyDose: 2, status: "draft", activityTypes: [{ activityId: "pilates" }] });
    expect((await POST(request({ clinicianId: "marc" }), plan)).status).toBe(403);
    setNow("2026-12-02T10:00:00");
    const approve = () => POST(request({ clinicianId: "claire" }), plan).then((r) => r.json());
    const approved = await approve();
    expect(approved).toMatchObject({ approvedBy: "claire", approvedAt: "2026-12-02T10:00:00", status: "approved" });
    setNow("2026-12-03T10:00:00");
    expect(await approve()).toEqual(approved);
    expect((await PATCH(request({ weeklyDose: 7 }), plan)).status).toBe(409);
    expect((await read()).plan).toEqual(approved);
    await sql`insert into plan (id, member_id, status, weekly_dose, activity_types)
      select 'new-draft', member_id, 'draft', weekly_dose, activity_types from plan where id = 'plan-sophie'`;
    expect((await POST(request({ clinicianId: "claire" }), ctx("new-draft"))).status).toBe(409);
    expect((await GET(new Request("http://test"), ctx("someone-else"))).status).toBe(404);
  });
});
