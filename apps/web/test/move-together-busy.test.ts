// Her calendar against a real Postgres (TEST_DATABASE_URL): the seeded busy blocks leave every demo session free, a
// clashing session is found before ranking, and act() refuses to book one (companion.md, section 13, checks 1 and 6).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { migrate, seed } from "../../../db/run.ts";
import { act } from "../src/server/move-together-act.ts";
import { clashes, clearPrivate, isFree, listActions } from "../src/server/move-together-private.ts";
import { say } from "../src/server/move-together-words.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_busy_${process.pid}`;

describe.skipIf(!url)("move-together calendar: busy blocks", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T12:25:00");
    await sql`delete from booking`;
    await sql`delete from private_action`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("leaves every session of the demo free for the people in it (companion.md, section 8)", async () => {
    const going: [string, string][] = [
      ["sophie", "c08-s2@2026-12-02"], ["marc", "c08-s2@2026-12-02"], // step 1: Wednesday's Pilates
      ["sophie", "c06-s1@2026-12-03"], ["marc", "c06-s1@2026-12-03"], // step 2: Thursday's swim, freed
      ["sophie", "c08-s3@2026-12-04"], ["lea", "c08-s3@2026-12-04"], // step 2: Friday's Pilates instead
      ["sophie", "c01-s1@2026-12-05"], ["lea", "c01-s1@2026-12-05"], // step 3: Léa's Saturday walk
    ];
    for (const [member, session] of going) expect([member, session, await isFree(sql, member, session)]).toEqual([member, session, true]);
  });

  it("finds the sessions that clash with her blocks, and only those", async () => {
    const ids = ["c10-s2@2026-12-02", "c06-s2@2026-12-04", "c20-s1@2026-12-01", "c08-s2@2026-12-02", "c20-s2@2026-12-04", "c08-s1@2026-11-30"];
    // Wednesday's 14:00 yoga (team meeting), Friday's 14:30 swim (work), Tuesday's 19:00 Pilates (dinner).
    expect([...(await clashes(sql, "sophie", ids))].sort()).toEqual(["c06-s2@2026-12-04", "c10-s2@2026-12-02", "c20-s1@2026-12-01"]);
    expect(await clashes(sql, "sophie", [])).toEqual(new Set());
    // Marc's work ends at 12:15 and the Pilates starts at 12:30; Léa has no block on Wednesday at 14:00.
    expect(await isFree(sql, "marc", "c08-s2@2026-12-02")).toBe(true);
    expect(await isFree(sql, "lea", "c10-s2@2026-12-02")).toBe(true);
  });

  it("act() refuses to book a session in a busy block: nothing booked, the refusal logged in fixed words", async () => {
    const r = await act(sql, {
      memberId: "sophie", action: "book", sessionId: "c06-s2@2026-12-04", origin: "proposal", herYes: true, care: "carry_on",
    });
    expect(r?.line).toMatchObject({ action: "book", outcome: "refused", reason: "busy", text: say("refused_busy") });
    expect(r?.booking).toBe(null);
    expect(await sql`select * from booking`).toHaveLength(0);
    expect((await listActions(sql, "sophie", "2026-12-02T23:59:59")).map((a) => a.reason)).toEqual(["busy"]);
  });

  it("a free session still books", async () => {
    const r = await act(sql, {
      memberId: "sophie", action: "book", sessionId: "c08-s3@2026-12-04", origin: "proposal", herYes: true, care: "carry_on",
    });
    expect(r?.line.outcome).toBe("done");
  });

  it("the demo reset keeps the seeded calendar", async () => {
    const before = (await sql`select count(*)::int as n from private_busy`)[0]!.n;
    expect(before).toBeGreaterThan(0);
    await clearPrivate(sql);
    expect((await sql`select count(*)::int as n from private_busy`)[0]!.n).toBe(before);
  });
});
