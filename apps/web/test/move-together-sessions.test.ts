// Her session list (spec 2, the ranker) against a real Postgres (TEST_DATABASE_URL): the plain-code filters and fixed
// order, the friends going, her calendar, memory and care level (companion.md, section 13), and the model's guard.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow, stubProvider, type Provider } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { setProvider } from "../src/server/model.ts";
import { remember } from "../src/server/move-together-private.ts";
import { friendsLine, sessionsFor } from "../src/server/move-together-sessions.ts";
import { hasHealthWord, say } from "../src/server/move-together-words.ts";
import plan from "@packs/move-together/fixtures/plan.json" with { type: "json" };

const url = process.env.TEST_DATABASE_URL;
const schema = `t_sessions_${process.pid}`;
const failing: Provider = { name: "failing", generate: async () => { throw new Error("down"); } };
const answering = (items: { sessionId: string; privateReason: string; sharedReason: string }[]) =>
  stubProvider({ "move-together.rankSessions": JSON.stringify({ items }) });
const WED_PILATES = "c08-s2@2026-12-02";
const WED_SWIM = "c21-s2@2026-12-02";

describe("friendsLine", () => {
  it("names who is going, never why", () => {
    expect([friendsLine([]), friendsLine(["Marc"]), friendsLine(["Léa", "Marc"])]).toEqual([
      null, say("oneFriendGoing", { friend: "Marc" }), say("friendsGoing", { friends: "Léa and Marc" }),
    ]);
  });
});

describe.skipIf(!url)("move-together sessions (spec 2)", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const list = (date: string, at: string, model: Provider = failing) => sessionsFor(sql, model, "sophie", date, at);
  const ids = (l: S.SessionList) => l.items.map((i) => i.session.id);
  const marcBooks = (session = WED_PILATES) =>
    sql`insert into booking (id, member_id, session_id, created_at) values (${`bk-marc-${session}`}, 'marc', ${session}, '2026-12-01T19:00:00')`;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    for (const t of ["booking", "private_answer", "private_memory"]) await sql`delete from ${sql(t)}`;
    await sql`update member set incognito = false, sharing = true`;
  });
  afterAll(async () => {
    setNow(null);
    setProvider(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("only her plan's activities, not started yet, with a spot left (check 1)", async () => {
    const inPlan = new Set(plan.activityTypes.map((a) => a.activityId));
    const wed = await list("2026-12-02", "2026-12-02T12:00:00");
    expect(ids(wed).sort()).toEqual([WED_PILATES, WED_SWIM]);
    expect(wed.items.every((i) => inPlan.has(i.session.activity))).toBe(true);
    expect(ids(await list("2026-12-02", "2026-12-02T13:00:00"))).toEqual([WED_SWIM]); // 12:30 has started
    const [{ spots }] = await sql<{ spots: number }[]>`select spots_left as spots from session_instance where id = ${WED_SWIM}`;
    await sql`update session_instance set spots_left = 0 where id = ${WED_SWIM}`;
    expect(ids(await list("2026-12-02", "2026-12-02T12:00:00"))).toEqual([WED_PILATES]);
    await sql`update session_instance set spots_left = ${spots} where id = ${WED_SWIM}`;
  });

  it("friends going come first, with their names and a shared reason that says so; sharing off counts nobody (check 4)", async () => {
    await marcBooks();
    const wed = await list("2026-12-02", "2026-12-02T12:00:00");
    expect(wed.items[0]).toMatchObject({ session: { id: WED_PILATES }, friendsGoing: 1, friendNames: ["Marc"], sharedReason: say("oneFriendGoing", { friend: "Marc" }) });
    expect(wed.items[0]!.privateReason).toBe(plan.activityTypes.find((a) => a.activityId === "pilates")!.reason);
    await sql`update member set sharing = false where id = 'marc'`;
    expect((await list("2026-12-02", "2026-12-02T12:00:00")).items.find((i) => i.session.id === WED_PILATES)).toMatchObject({ friendsGoing: 0, friendNames: [] });
  });

  it("a session in a busy block of her calendar isn't listed (section 13)", async () => {
    const fri = await list("2026-12-04", "2026-12-04T08:00:00");
    expect(ids(fri)).not.toContain("c06-s2@2026-12-04"); // 14:30 swim, during work
    expect(ids(fri).sort()).toEqual(["c08-s3@2026-12-04", "c20-s2@2026-12-04"]);
  });

  it("memory keeps out an activity she said isn't for her (section 13)", async () => {
    await remember(sql, "sophie", { kind: "not_for_me", activity: "swimming" }, "2026-12-01T10:00:00", "mo-test");
    expect(ids(await list("2026-12-02", "2026-12-02T12:00:00"))).toEqual([WED_PILATES]);
  });

  it("at ease off only gentle sessions; at talk to a doctor, nothing (check 5)", async () => {
    const said = (level: S.CareLevel) => sql`insert into private_answer (id, member_id, moment_id, kind, choice, words, level, at)
      values (${`an-${level}`}, 'sophie', 'mo-sophie-2', 'afterwards', 'fine', '', ${level}, '2026-12-01T20:00:00')`;
    await said("ease_off");
    expect(ids(await list("2026-12-02", "2026-12-02T12:00:00"))).toEqual([WED_PILATES]); // swimming is moderate
    await said("see_doctor");
    expect(await list("2026-12-02", "2026-12-02T12:00:00")).toEqual({ date: "2026-12-02", rankedBy: "fallback", items: [] });
  });

  it("nothing more once the week's dose is booked", async () => {
    for (const s of ["c08-s1@2026-11-30", "c20-s1@2026-12-01", "c06-s1@2026-12-03"])
      await sql`insert into booking (id, member_id, session_id, created_at) values (${`bk-${s}`}, 'sophie', ${s}, '2026-11-29T10:00:00')`;
    expect((await list("2026-12-02", "2026-12-02T12:00:00")).items).toEqual([]);
  });

  it("the model's order and reasons, when they pass the guard; what it leaves out keeps its place at the end", async () => {
    await marcBooks();
    const r = await list("2026-12-02", "2026-12-02T12:00:00", answering([{ sessionId: WED_SWIM, privateReason: "Moves without load", sharedReason: "An easy evening swim" }]));
    expect(r.rankedBy).toBe("model");
    expect(r.items.map((i) => [i.session.id, i.sharedReason])).toEqual([[WED_SWIM, "An easy evening swim"], [WED_PILATES, say("oneFriendGoing", { friend: "Marc" })]]);
  });

  it("an unknown session, a duplicate, a health word or a failing model leaves the fixed order (checks 2, 3 and 6)", async () => {
    await marcBooks();
    const fixedIds = ids(await list("2026-12-02", "2026-12-02T12:00:00"));
    const ok = { privateReason: "x", sharedReason: "Fun with friends" };
    for (const model of [
      answering([{ sessionId: "c99-s1@2026-12-02", ...ok }]),
      answering([{ sessionId: WED_SWIM, ...ok }, { sessionId: WED_SWIM, ...ok }]),
      answering([{ sessionId: WED_SWIM, privateReason: "x", sharedReason: "Easy on your back pain" }]),
      failing,
    ]) {
      const r = await list("2026-12-02", "2026-12-02T12:00:00", model);
      expect([r.rankedBy, ids(r)]).toEqual(["fallback", fixedIds]);
      for (const i of r.items) expect([i.sharedReason, hasHealthWord(i.sharedReason)]).toEqual([i.sharedReason, false]);
    }
  });

  it("the route answers with its schema, for ?date= and for today", async () => {
    setProvider(failing);
    const { GET } = await import("../app/api/members/[id]/sessions/route.ts");
    const ctx = { params: Promise.resolve({ id: "sophie" }) };
    setNow("2026-12-02T12:00:00");
    const today = S.SessionList.parse(await (await GET(new Request("http://t/x"), ctx)).json());
    expect([today.date, today.items.length > 0]).toEqual(["2026-12-02", true]);
    const fri = S.SessionList.parse(await (await GET(new Request("http://t/x?date=2026-12-04"), ctx)).json());
    expect(fri.date).toBe("2026-12-04");
  });
});
