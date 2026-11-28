// moments(member, now) with a moved clock: companion.md check 1. Pure, no database, no model; then the route.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { CurrentMoment, Moment } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { isNight, moments, type CompanionMember } from "../src/server/move-together-companion.ts";
import fixture from "@packs/move-together/fixtures/moments.json" with { type: "json" };

const due = fixture.map((f) => Moment.parse(f.moment));
const sophie = (incognito = false): CompanionMember => ({ id: "sophie", incognito, due });
const at = (wall: string) => moments(sophie(), wall);

describe("moments(member, now): check 1 of companion.md", () => {
  it("gives one moment in the day: the slow start at 12:25 on the demo Wednesday", () => {
    const m = at("2026-12-02T12:25:00");
    expect(m?.id).toBe("mo-sophie-1");
    expect(m?.kind).toBe("slow_start");
  });

  it("gives only the latest when several have come, and the next one once the clock moves on", () => {
    expect(at("2026-12-02T13:45:00")?.id).toBe("mo-sophie-2");
    expect(at("2026-12-02T13:50:00")?.at).toBe("2026-12-02T13:50:00");
  });

  it("gives none before her first moment of the day, and none carried over from an earlier day", () => {
    expect(at("2026-12-02T12:24:59")).toBeNull();
    expect(at("2026-12-01T12:00:00")).toBeNull();
  });

  it("gives none at night, from 21:00 until 08:00", () => {
    for (const t of ["2026-12-02T21:00:00", "2026-12-02T23:30:00", "2026-12-03T00:00:00", "2026-12-03T07:59:59"]) {
      expect(moments({ id: "sophie", incognito: false, due: [{ ...due[0]!, at: t }] }, t)).toBeNull();
    }
    expect(isNight("2026-12-02T20:59:59")).toBe(false);
    expect(isNight("2026-12-03T08:00:00")).toBe(false);
  });

  it("gives none in incognito, at a time it would otherwise speak", () => {
    expect(moments(sophie(true), "2026-12-02T12:25:00")).toBeNull();
  });

  it("never gives another member's moment", () => {
    expect(moments({ id: "marc", incognito: false, due }, "2026-12-02T12:25:00")).toBeNull();
  });
});

// The route with a real Postgres (TEST_DATABASE_URL): her incognito switch, read from her member row.
const url = process.env.TEST_DATABASE_URL;
const schema = `t_moment_${process.pid}`;

describe.skipIf(!url)("GET members/[id]/moment with a database: none in incognito", () => {
  const admin = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const get = async (t: string) => {
    setNow(t);
    const { GET } = await import("../app/api/members/[id]/moment/route.ts");
    const res = await GET(new Request("http://t"), { params: Promise.resolve({ id: "sophie" }) });
    return CurrentMoment.parse(await res.json());
  };

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(admin, schema);
    await seed(admin);
  });
  afterAll(async () => {
    setNow(null);
    await admin.unsafe(`drop schema if exists "${schema}" cascade`);
    await admin.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("gives the slow start with incognito off, and nothing once she switches it on", async () => {
    await admin`update member set incognito = false where id = 'sophie'`;
    expect((await get("2026-12-02T12:25:00")).moment?.kind).toBe("slow_start");
    await admin`update member set incognito = true where id = 'sophie'`;
    expect((await get("2026-12-02T12:25:00")).moment).toBeNull();
  });
});
