// POST /api/check-ins through the real route and a real Postgres (TEST_DATABASE_URL): spec 4, checks 1, 2, 3, 4 and 7.
// The screens' case: Sophie–Marc at ×1.5, Sophie–Léa at ×1.2, Marc and Léa not friends, so the group earns 42.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { CheckInResult } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_ci_${process.pid}`;
const PILATES = "c08-s2@2026-12-02"; // Wednesday 12:30, 45 min, at the club whose sticker reads 731904
const MONDAY = "c08-s1@2026-11-30";

describe.skipIf(!url)("POST /api/check-ins", () => {
  const sql = url ? connect(url, schema) : (undefined as never);
  const checkIn = async (data: Record<string, string>) => {
    const { POST } = await import("../app/api/check-ins/route.ts");
    const res = await POST(new Request("http://t/api/check-ins", { method: "POST", body: JSON.stringify(data) }));
    return { status: res.status, body: await res.json() };
  };
  const byCode = (memberId: string) => checkIn({ memberId, method: "code", code: "731904" });
  const byQr = (memberId: string, sessionId = PILATES) => checkIn({ memberId, method: "qr", sessionId });
  const booked = async (...members: string[]) => {
    for (const m of members) await sql`insert into booking (id, member_id, session_id, created_at) values (${`bk-${m}`}, ${m}, ${PILATES}, '2026-12-01T10:00:00')`;
  };
  const ledger = () => sql`select member_id, kind, amount from ledger_entry order by member_id`;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:20:00");
    for (const t of ["ledger_entry", "check_in", "booking"]) await sql`delete from ${sql(t)}`;
    await sql`update member set sharing = true, incognito = false`;
    await sql`update pair_streak set multiplier = 1.5 where a = 'marc' and b = 'sophie'`;
    await sql`update pair_streak set multiplier = 1.2 where a = 'lea' and b = 'sophie'`;
    await sql`update plan set status = 'approved', weekly_dose = 3 where member_id = 'sophie'`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("check 1: open from 15 minutes before the start until the end, and only for a session she booked", async () => {
    await booked("sophie", "marc");
    setNow("2026-12-02T12:14:59");
    expect(await byCode("sophie")).toMatchObject({ status: 409, body: { error: "No session you booked is open for check-in with that code right now." } });
    expect(await byQr("sophie")).toMatchObject({ status: 409, body: { error: "Check-in opens at 12:15, 15 minutes before the start." } });
    setNow("2026-12-02T12:15:00");
    expect((await byCode("sophie")).status).toBe(201);
    setNow("2026-12-02T13:15:01");
    expect(await byQr("marc")).toMatchObject({ status: 409, body: { error: "This session is over." } });
    setNow("2026-12-02T12:20:00");
    expect(await byQr("lea")).toMatchObject({ status: 409, body: { error: "You haven't booked this session." } });
    expect((await checkIn({ memberId: "lea", method: "code", code: "000000" })).status).toBe(409);
  });

  it("checks 2, 3 and 7: alone pays 10, a friend arriving tops it up, and the group earns 42 in one entry each", async () => {
    await booked("sophie", "marc", "lea");
    const alone = CheckInResult.parse((await byCode("sophie")).body);
    expect(alone).toMatchObject({ together: [], berries: { amount: 10, formula: "10 for showing up" }, pairs: [], planProgress: { done: 1, dose: 3 } });
    expect(alone.checkIn).toMatchObject({ id: `ci-sophie-${PILATES}`, sessionId: PILATES, at: "2026-12-02T12:20:00", method: "code" });

    setNow("2026-12-02T12:22:00");
    const marc = await byQr("marc");
    expect(marc.status).toBe(201);
    expect(marc.body).toMatchObject({ together: ["Sophie"], berries: { amount: 15, formula: "10 × 1.5 with Sophie" }, pairs: [{ friendName: "Sophie", multiplierNextWeek: 1.6 }] });
    expect(await ledger()).toEqual([
      { member_id: "marc", kind: "together", amount: 15 },
      { member_id: "sophie", kind: "together", amount: 15 },
    ]);

    expect((await byQr("lea")).body).toMatchObject({ together: ["Sophie"], berries: { amount: 12 } });
    const again = await byCode("sophie");
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({
      checkIn: { at: "2026-12-02T12:20:00" }, together: ["Léa", "Marc"], berries: { amount: 15, formula: "10 × 1.5 with Marc" },
      pairs: [{ friendName: "Léa", multiplierNextWeek: 1.3 }, { friendName: "Marc", multiplierNextWeek: 1.6 }],
    });
    const rows = await ledger();
    expect(rows.length).toBe(3);
    expect(rows.reduce((sum, r) => sum + r.amount, 0)).toBe(42);
  });

  it("an incognito friend doesn't count as together, and still earns the base Berries", async () => {
    await booked("sophie", "marc");
    await sql`update member set incognito = true where id = 'marc'`;
    await byCode("sophie");
    const marc = await byCode("marc");
    expect(marc.body).toMatchObject({ together: [], berries: { amount: 10 } });
    expect((await byCode("sophie")).body).toMatchObject({ together: [], berries: { amount: 10 } });
  });

  it("nothing beyond the week's dose, and no ledger entry for it", async () => {
    await booked("sophie");
    await sql`update plan set weekly_dose = 1 where member_id = 'sophie'`;
    await sql`insert into check_in (id, member_id, session_id, at, method) values ('ci-mon', 'sophie', ${MONDAY}, '2026-11-30T18:30:00', 'qr')`;
    const r = await byCode("sophie");
    expect(r.body).toMatchObject({ berries: { amount: 0, formula: "Beyond this week's dose, so no Berries" }, planProgress: { done: 2, dose: 1 } });
    expect(await ledger()).toEqual([]);
  });

  it("404 for an unknown member or session", async () => {
    expect((await byCode("nobody")).status).toBe(404);
    expect((await byQr("sophie", "nope@2026-12-02")).status).toBe(404);
  });

  it("scanning a friend's code checks both in to the session they both booked, together", async () => {
    const byFriend = (memberId: string, code: string) => checkIn({ memberId, method: "friend", code });
    expect(await byFriend("marc", "000000")).toMatchObject({ status: 404, body: { error: "No one has that code. Check the six digits." } });
    expect(await byFriend("marc", "315770")).toMatchObject({ status: 400, body: { error: "That's your own code." } });
    await booked("marc");
    expect(await byFriend("marc", "482193")).toMatchObject({
      status: 409, body: { error: "You two haven't both booked a session that is open for check-in right now." },
    });
    await booked("sophie");
    const r = await byFriend("marc", "482193"); // Marc scans Sophie's Profile QR
    expect(r.status).toBe(201);
    const body = CheckInResult.parse(r.body);
    expect(body.checkIn).toMatchObject({ memberId: "marc", sessionId: PILATES, method: "friend" });
    expect(body.together).toEqual(["Sophie"]);
    expect(await sql`select member_id, method from check_in order by member_id`).toEqual([
      { member_id: "marc", method: "friend" }, { member_id: "sophie", method: "friend" },
    ]);
    expect(await ledger()).toEqual([
      { member_id: "marc", kind: "together", amount: 15 }, { member_id: "sophie", kind: "together", amount: 15 },
    ]);
    // Sophie scanning Marc back changes nothing.
    expect((await byFriend("sophie", "315770")).status).toBe(200);
  });
});
