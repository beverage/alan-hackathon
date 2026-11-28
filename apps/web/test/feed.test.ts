// The feed against a real Postgres (TEST_DATABASE_URL): companion.md, section 7, through the route.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { hasHealthWord } from "../src/server/move-together-words.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_feed_${process.pid}`;
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const S1 = "c08-s2@2026-12-02";

describe.skipIf(!url)("move-together feed", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  let s2 = "";
  const feedOf = async (m: string) => {
    const { GET } = await import("../app/api/members/[id]/feed/route.ts");
    return S.Feed.parse(await (await GET(new Request("http://t/x"), id(m))).json());
  };
  const lines = async (m: string) => (await feedOf(m)).items.map((i) => [i.kind, i.audience, i.text]);

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    [{ id: s2 }] = await sql<{ id: string }[]>`select id from session_instance where id <> ${S1} and date = '2026-12-01' limit 1`;
  });
  beforeEach(async () => {
    setNow("2026-12-02T13:45:00");
    for (const t of ["booking", "check_in", "pause", "ledger_entry", "invitation", "private_moment"]) await sql`delete from ${sql(t)}`;
    await sql`delete from friendship where source = 'app'`;
    await sql`update member set sharing = true, incognito = false`;
    // Marc books and both check in together; Léa checks in alone the day before; Sophie earns Berries.
    await sql`insert into booking (id, member_id, session_id, created_at) values
      ('bk-m', 'marc', ${S1}, '2026-12-02T09:40:00'), ('bk-late', 'marc', ${s2}, '2026-12-02T20:00:00')`;
    await sql`insert into check_in (id, member_id, session_id, at, method) values
      ('ci-s', 'sophie', ${S1}, '2026-12-02T12:31:00', 'code'), ('ci-m', 'marc', ${S1}, '2026-12-02T12:29:00', 'code'),
      ('ci-l', 'lea', ${s2}, '2026-12-01T10:05:00', 'code')`;
    await sql`insert into ledger_entry (id, member_id, kind, session_id, base, multiplier, amount, at) values
      ('le-s', 'sophie', 'together', ${S1}, 10, 1.2, 12, '2026-12-02T12:31:00'),
      ('le-m', 'marc', 'together', ${S1}, 10, 1.2, 12, '2026-12-02T12:29:00')`;
    await sql`insert into pause (member_id, week, set_by) values ('lea', '2026-11-30', 'member')`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("shows her friends' events, the pair's and her own Berries, newest first, nothing after now()", async () => {
    const f = await feedOf("sophie");
    expect(f.items.map((i) => i.at)).toEqual([...f.items.map((i) => i.at)].sort().reverse());
    expect(f.items.every((i) => i.at <= "2026-12-02T13:45:00")).toBe(true);
    expect(f.items.map((i) => [i.kind, i.audience])).toEqual([
      ["berries", "member"],
      ["together", "pair"],
      ["booked", "friends"],
      ["checked_in", "friends"],
      ["streak_paused", "pair"],
    ]);
    expect(f.items.find((i) => i.kind === "together")).toMatchObject({ actorName: "Marc", activityId: "pilates", clubName: "Pilates Collective Republique" });
    expect(f.items.find((i) => i.kind === "berries")?.actorName).toBeUndefined();
    expect(f.items.find((i) => i.kind === "together")!.text).toBe("You and Marc checked in together at Pilates");
    expect(f.items.find((i) => i.kind === "berries")!.text).toBe("+12 Berries: 10 × 1.2 with friends");
    expect(f.items.find((i) => i.kind === "streak_paused")!.text).toBe("Your streak with Léa is paused this week");
  });

  it("her Berries and companion lines are hers alone", async () => {
    await sql`insert into private_moment (id, member_id, kind, at, text) values ('mo-1', 'sophie', 'slow_start', '2026-12-02T12:25:00', 'Marc is going to Pilates at 12:30. Want to go together?')`;
    expect(await lines("sophie")).toContainEqual(["companion", "member", "Marc is going to Pilates at 12:30. Want to go together?"]);
    const marc = await lines("marc");
    expect(marc.filter(([k]) => k === "companion")).toEqual([]);
    expect(marc.filter(([k]) => k === "berries")).toEqual([["berries", "member", "+12 Berries: 10 × 1.2 with friends"]]);
    // Léa isn't Marc's friend: her pause and check-in don't reach him.
    expect(marc.map(([, , t]) => t).join(" ")).not.toContain("Léa");
  });

  it("a friend with sharing off or in incognito shows nothing; her own pause is one line", async () => {
    await sql`update member set sharing = false where id = 'marc'`;
    await sql`update member set incognito = true where id = 'lea'`;
    await sql`insert into pause (member_id, week, set_by) values ('sophie', '2026-11-30', 'member')`;
    expect(await lines("sophie")).toEqual([
      ["berries", "member", "+12 Berries: 10 × 1.2 with friends"],
      ["streak_paused", "friends", "You paused this week. Your streaks are safe"],
    ]);
  });

  it("a streak is on again the Monday after a pause, not while the next week is paused too", async () => {
    const resumed = async () => (await lines("sophie")).filter(([k]) => k === "streak_resumed");
    expect(await resumed()).toEqual([]); // Léa's week isn't over
    setNow("2026-12-07T09:00:00");
    expect(await resumed()).toEqual([["streak_resumed", "pair", "Your streak with Léa is on again"]]);

    await sql`insert into pause (member_id, week, set_by) values ('lea', '2026-12-07', 'member'), ('sophie', '2026-12-07', 'member')`;
    expect(await resumed()).toEqual([]);
    setNow("2026-12-14T08:00:00");
    expect(await resumed()).toEqual([
      ["streak_resumed", "pair", "Your streak with Léa is on again"],
      ["streak_resumed", "friends", "Your streaks are on again"],
    ]);
  });

  it("a session a club added reaches everyone from the moment it's added", async () => {
    const club = async (m: string) => (await lines(m)).filter(([k]) => k === "club_session");
    setNow("2026-12-03T09:59:00");
    expect(await club("sophie")).toEqual([]);
    setNow("2026-12-03T10:00:00");
    const walk = ["club_session", "nearby", "Montsouris Morning Walkers added a beginner session: Walking, Saturdays at 10:00"];
    for (const m of ["sophie", "marc", "lea"]) expect(await club(m)).toEqual([walk]);

    await sql`update session_pattern set added_at = '2026-12-03T08:00:00' where id = 'c08-s3'`;
    try {
      expect(await club("marc")).toEqual([walk, ["club_session", "nearby", "Pilates Collective Republique added a session: Pilates, Fridays at 17:00"]]);
    } finally {
      await sql`update session_pattern set added_at = null where id = 'c08-s3'`;
    }
  });

  it("a newcomer: her welcome, and a line for her friends only, from the moment she joins", async () => {
    const joined = async (m: string) => (await lines(m)).filter(([k]) => k === "newcomer");
    await sql`insert into friendship (a, b, since, source) values ('nadia', 'sophie', '2026-12-03', 'app') on conflict do nothing`;
    setNow("2026-12-03T17:59:00");
    expect(await joined("sophie")).toEqual([]);
    expect(await joined("nadia")).toEqual([]);
    setNow("2026-12-03T18:00:00");
    expect(await joined("sophie")).toEqual([["newcomer", "involved", "Nadia just joined Move Together"]]);
    expect(await joined("nadia")).toEqual([["newcomer", "involved", "Welcome to Move Together"]]);
    expect(await joined("marc")).toEqual([]); // not her friend
    await sql`update member set incognito = true where id = 'nadia'`;
    expect(await joined("sophie")).toEqual([]);
  });

  it("nothing for friends or the pair carries a health word; an unknown member is a 404", async () => {
    for (const m of ["sophie", "marc", "lea"])
      for (const i of (await feedOf(m)).items.filter((i) => i.audience !== "member")) expect([i.text, hasHealthWord(i.text)]).toEqual([i.text, false]);
    const { GET } = await import("../app/api/members/[id]/feed/route.ts");
    expect((await GET(new Request("http://t/x"), id("nobody"))).status).toBe(404);
  });
});
