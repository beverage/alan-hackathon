// companion.md section 13, check 4: what reaches the model holds no friend name, no answer line and no id. A recording
// provider keeps every request, and the tests look for each name, member id and answer in what it got. The database
// part runs the real sessions path (TEST_DATABASE_URL; CI provides one, skipped without it); it also proves check 2:
// after "bad time" for an hour, no session at that hour is proposed.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { ModelRequest, Provider } from "@base/core";
import { connect } from "@base/db";
import type { SessionInstance } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { rankSessions, wordMoment, type Candidate } from "../src/server/move-together-ai.ts";
import { remember } from "../src/server/move-together-private.ts";
import { clearRankings, sessionsFor } from "../src/server/move-together-sessions.ts";

/** Keeps each request and answers with `answer`. */
const recording = (answer: string) => {
  const seen: ModelRequest[] = [];
  const model: Provider = { name: "recording", generate: async (req) => (seen.push(req), answer) };
  return { seen, model, sent: () => seen.map((r) => `${r.system}\n${r.prompt}`).join("\n") };
};
/** True when `word` appears as a whole word (an id inside "c08-s1@…" doesn't count as the word "s1"). */
const has = (text: string, word: string) =>
  new RegExp(`(^|[^\\p{L}\\p{N}_])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^\\p{L}\\p{N}_])`, "iu").test(text);

const session = (id: string, over: Partial<SessionInstance> = {}): Candidate => ({
  id, patternId: "c08-s2", clubId: "c08", activity: "pilates", name: "Pilates Collective République", area: "Paris 11e",
  date: "2026-12-02", start: "12:30", durationMin: 45, priceEur: 12, spotsLeft: 5, createdBy: null, friendsGoing: 1, ...over,
});

describe("rankSessions: what the model reads", () => {
  it("only the timetable fields and how many friends go, never a member id", async () => {
    const r = recording(JSON.stringify({ items: [] }));
    await rankSessions(r.model, { plan: "Activities: Pilates", candidates: [session("c08-s2@2026-12-02", { createdBy: "sophie" })] });
    expect(r.seen).toHaveLength(1);
    expect(has(r.sent(), "sophie")).toBe(false);
    const listed = JSON.parse(r.seen[0]!.prompt.split("Candidates:\n")[1]!) as Record<string, unknown>[];
    expect(Object.keys(listed[0]!).sort()).toEqual(
      ["activity", "area", "date", "durationMin", "friendsGoing", "id", "name", "priceEur", "spotsLeft", "start"],
    );
  });
});

describe("wordMoment: what the model reads", () => {
  it("the blanks' names only, never what fills them", async () => {
    const r = recording("{friend} is off to {activity} at {start}. Join?");
    const vars = { friend: "Marc", activity: "Pilates", start: "12:30", dose: 3 };
    const line = await wordMoment(r.model, { kind: "friend_going", vars, level: "carry_on" });
    expect(line).toBe("Marc is off to Pilates at 12:30. Join?"); // plain code fills the blanks afterwards
    for (const value of ["Marc", "Pilates", "12:30"]) expect([value, has(r.sent(), value)]).toEqual([value, false]);
    for (const blank of ["friend", "activity", "start", "dose"]) expect(r.sent()).toContain(blank);
  });
});

const url = process.env.TEST_DATABASE_URL;
const schema = `t_inputs_${process.pid}`;
const PILATES = "c08-s2@2026-12-02";
const SWIM = "c21-s2@2026-12-02";
const HER_WORDS = "Loved it, though my back was a bit stiff on the stairs after";

describe.skipIf(!url)("the sessions path, against the database", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    clearRankings();
    for (const t of ["booking", "private_answer", "private_memory"]) await sql`delete from ${sql(t)}`;
  });
  afterAll(async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("no friend name, no member id and none of her answers reach the ranker (check 4)", async () => {
    await sql`insert into booking (id, member_id, session_id, created_at) values ('bk-marc', 'marc', ${PILATES}, '2026-12-01T19:00:00'),
      ('bk-lea', 'lea', ${SWIM}, '2026-12-01T19:30:00')`;
    await sql`insert into private_answer (id, member_id, moment_id, kind, choice, words, level, at)
      values ('an-1', 'sophie', 'mo-sophie-2', 'afterwards', 'loved_it', ${HER_WORDS}, 'carry_on', '2026-12-01T20:00:00')`;
    await sql`insert into private_memory (id, member_id, kind, key, text, weight, at, source)
      values ('mem-1', 'sophie', 'answer', 'mo-sophie-2', ${HER_WORDS}, 0, '2026-12-01T20:00:00', 'app')`;
    const r = recording(JSON.stringify({ items: [] }));
    const list = await sessionsFor(sql, r.model, "sophie", "2026-12-02", "2026-12-02T12:00:00");
    expect(list.items.find((i) => i.session.id === PILATES)?.friendNames).toEqual(["Marc"]); // the list knows who…
    expect(r.seen).toHaveLength(1); // …the model was asked, and didn't
    const sent = r.sent();
    const people = await sql<{ id: string; name: string }[]>`select m.id, u.name from member m join app_user u on u.id = m.id`;
    expect(people.length).toBeGreaterThanOrEqual(3);
    for (const p of people) {
      expect([p.id, has(sent, p.id)]).toEqual([p.id, false]);
      expect([p.name, has(sent, p.name)]).toEqual([p.name, false]);
    }
    expect(sent.includes(HER_WORDS)).toBe(false);
    expect(has(sent, "stiff")).toBe(false);
  });

  it("after 'bad time' for 18:30, no session at 18:30 is proposed, that day or later in the week (check 2)", async () => {
    const r = recording(JSON.stringify({ items: [] }));
    // The seed's Friday 18:30 is tai chi, outside her plan, so add an in-plan swim then: memory, not the plan, must drop it.
    await sql`insert into session_instance (id, pattern_id, club_id, activity, name, area, date, start, duration_min, price_eur, spots_left)
      values ('t-swim@2026-12-04', null, 'c21', 'swimming', 'Evening lane swim', 'Paris 20e', '2026-12-04', '18:30', 45, 0, 10)
      on conflict (id) do nothing`;
    const days = [["2026-12-02", "2026-12-02T12:00:00"], ["2026-12-04", "2026-12-04T08:00:00"]] as const;
    const at1830 = async (day: string, at: string) =>
      (await sessionsFor(sql, r.model, "sophie", day, at)).items.filter((i) => i.session.start === "18:30").map((i) => i.session.id);
    expect(await at1830(...days[0])).toEqual([SWIM]);
    expect(await at1830(...days[1])).toEqual(["t-swim@2026-12-04"]);
    await remember(sql, "sophie", { kind: "bad_time", start: "18:30" }, "2026-12-02T11:00:00", "mo-test");
    clearRankings();
    for (const [day, at] of days) expect([day, await at1830(day, at)]).toEqual([day, []]);
  });
});
