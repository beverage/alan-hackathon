// The demo clock and reset through the real routes and a real Postgres (TEST_DATABASE_URL): companion.md check 7.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { now, setNow } from "@base/core";
import { connect } from "@base/db";
import { migrate, seed } from "../../../db/run.ts";
import { loadClock } from "../src/server/clock.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_clock_${process.pid}`;
const post = (body: unknown) => new Request("http://t/api/demo/clock", { method: "POST", body: JSON.stringify(body) });

describe.skipIf(!url)("demo clock and reset (check 7 of companion.md)", () => {
  const admin = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    process.env.DEMO_NOW = "2026-12-02T12:25:00";
    await migrate(admin, schema);
    await seed(admin);
  });
  afterAll(async () => {
    setNow(null);
    delete process.env.DEMO_NOW;
    await admin.unsafe(`drop schema if exists "${schema}" cascade`);
    await admin.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("keeps one row however often it steps, and a restart reads it back", async () => {
    const { POST } = await import("../app/api/demo/clock/route.ts");
    await POST(post({ now: "2026-12-03T09:00:00" }));
    await POST(post({ now: "2026-12-04T09:00:00" }));
    expect(await admin`select now from demo_clock`).toEqual([{ now: "2026-12-04T09:00:00" }]);
    setNow(null); // what a restart loses
    expect(now()).toBe("2026-12-02T12:25:00");
    await loadClock(admin);
    expect(now()).toBe("2026-12-04T09:00:00");
  });

  it("overlapping requests for the same time produce the same card and count as a single step", async () => {
    const { POST } = await import("../app/api/demo/clock/route.ts");
    const step = (wall: string) => POST(post({ now: wall }));
    await step("2026-12-02T17:59:59");
    const target = "2026-12-02T18:00:00";
    const results = await Promise.all([step(target), step(target)]);
    expect(await Promise.all(results.map((r) => r.json()))).toEqual([{ now: target }, { now: target }]);
    const cards = () => admin`select id from private_moment where kind = 'tomorrow' and member_id = 'sophie' and at = ${target}`;
    const first = await cards();
    expect(first).toHaveLength(1);
    await step(target);
    expect(await cards()).toEqual(first);
  });

  it("reset deletes what the app wrote, keeps the history and puts the clock back", async () => {
    const [m, m2] = await admin<{ id: string }[]>`select id from member order by id limit 2`;
    const [s] = await admin<{ id: string }[]>`select id from session_instance order by id limit 1`;
    await admin`insert into booking (id, member_id, session_id, created_at, source)
      values ('b-history', ${m2!.id}, ${s!.id}, '2026-11-25T12:00:00', 'history') on conflict (member_id, session_id) do nothing`;
    const before = (await admin`select count(*)::int as n from booking where source = 'history'`)[0]!.n;
    await admin`insert into booking (id, member_id, session_id, created_at) values ('b-app', ${m!.id}, ${s!.id}, '2026-12-04T09:00:00')`;
    await admin`insert into invitation (id, for_member, about_member, session_id, text, at)
      values ('i-app', ${m!.id}, ${m!.id}, ${s!.id}, 'x', '2026-12-04T09:00:00')`;

    const { POST } = await import("../app/api/demo/reset/route.ts");
    expect(await (await POST()).json()).toEqual({ now: "2026-12-02T12:25:00" });
    // The only app booking left is the scripted one the reset puts back: her Thursday swim, which the swap frees.
    expect(await admin`select member_id, session_id from booking where source = 'app'`).toEqual([{ member_id: "sophie", session_id: "c06-s1@2026-12-03" }]);
    expect((await admin`select count(*)::int as n from invitation`)[0]!.n).toBe(0);
    expect((await admin`select count(*)::int as n from booking where source = 'history'`)[0]!.n).toBe(before);
    expect(before).toBeGreaterThan(0);
    expect(await admin`select now from demo_clock`).toEqual([]);
  });
});
