// companion.md, check 2 against a real Postgres (TEST_DATABASE_URL; CI provides one, skipped without it): with her
// moments in the private store, GET /api/members/:id/moment steps through the demo's cards in order, stops showing a
// moment once it is answered, reads the care level from her answers, and stays silent in incognito.
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { CurrentMoment } from "@base/shared";
import fixture from "@packs/move-together/fixtures/moments.json" with { type: "json" };
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_moment_${process.pid}`;
const friendId: Record<string, string> = { Marc: "marc", Léa: "lea" };

describe.skipIf(!url)("moment route on the private store", () => {
  const admin = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(admin, schema);
    await seed(admin);
    const sessions = new Set((await admin<{ id: string }[]>`select id from session_instance`).map((r) => r.id));
    const known = (s: { id: string } | null) => (s && sessions.has(s.id) ? s.id : null);
    for (const { moment: m } of fixture) {
      await admin`insert into private_moment (id, member_id, kind, at, text, session_id, friend_id, action, replaces_session_id)
        values (${m.id}, ${m.memberId}, ${m.kind}, ${m.at}, ${m.text}, ${known(m.session)},
          ${m.friendName ? (friendId[m.friendName] ?? null) : null}, ${m.action}, ${known(m.replaces)})
        on conflict (id) do nothing`;
    }
  });
  afterEach(() => setNow(null));
  afterAll(async () => {
    await admin.unsafe(`drop schema if exists "${schema}" cascade`);
    await admin.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  const momentAt = async (member: string, t: string) => {
    setNow(t);
    const { GET } = await import("../app/api/members/[id]/moment/route.ts");
    const res = await GET(new Request(`http://t/api/members/${member}/moment`), { params: Promise.resolve({ id: member }) });
    return CurrentMoment.parse(await res.json());
  };

  it("steps through Sophie's cards in the demo's order, from the database", async () => {
    const steps = [
      ["2026-12-02T12:25:00", "slow_start"],
      ["2026-12-02T13:45:00", "afterwards"],
      ["2026-12-02T13:50:00", "ease_off"],
      ["2026-12-03T09:00:00", "friend_going"],
      ["2026-12-08T09:00:00", "standing_offer"],
    ] as const;
    for (const [t, kind] of steps) expect([t, (await momentAt("sophie", t)).moment?.kind]).toEqual([t, kind]);
    const first = (await momentAt("sophie", "2026-12-02T12:25:00")).moment;
    expect(first).toMatchObject({ id: "mo-sophie-1", friendName: "Marc", session: { id: "c08-s2@2026-12-02", activity: "Pilates" } });
    expect((await momentAt("sophie", "2026-12-02T22:00:00")).moment).toBeNull();
  });

  it("stops showing an answered moment, and takes the level from her latest answer", async () => {
    await admin`update private_moment set status = 'accepted' where id = 'mo-sophie-3'`;
    expect((await momentAt("sophie", "2026-12-02T14:00:00")).moment?.id).toBe("mo-sophie-2"); // the next open one
    await admin`update private_moment set status = 'accepted' where id in ('mo-sophie-1', 'mo-sophie-2')`;
    await admin`insert into private_answer (id, member_id, moment_id, kind, choice, words, level, at)
      values ('ans-test', 'sophie', 'mo-sophie-2', 'afterwards', 'loved_it', 'a bit stiff', 'ease_off', '2026-12-02T13:48:00')`;
    const later = await momentAt("sophie", "2026-12-02T14:00:00");
    expect(later.moment).toBeNull();
    expect(later.level).toBe("ease_off");
    expect((await momentAt("sophie", "2026-12-03T09:00:00")).level).toBe("ease_off"); // lasts into the next day
    expect((await momentAt("sophie", "2026-12-08T09:00:00")).level).toBe("carry_on");
  });

  it("stays silent in incognito", async () => {
    await admin`update member set incognito = true where id = 'sophie'`;
    expect((await momentAt("sophie", "2026-12-02T12:25:00")).moment).toBeNull();
    await admin`update member set incognito = false where id = 'sophie'`;
  });
});
