// The companion's moments and her answers in the private store, against a real Postgres (TEST_DATABASE_URL): the
// scripted demo moments, the moment route over them, and every answer kept with its care level (companion.md,
// sections 4, 5 and 8).
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { seedMomentFixtures } from "../../../packs/move-together/seed.ts";
import { migrate, seed } from "../../../db/run.ts";
import { clearPrivate, findMoment, latestCare, stricter } from "../src/server/move-together-private.ts";
import { say } from "../src/server/move-together-words.ts";
import fixtures from "@packs/move-together/fixtures/moments.json" with { type: "json" };

const url = process.env.TEST_DATABASE_URL;
const schema = `t_moments_${process.pid}`;
const post = (data: unknown) =>
  new Request("http://t/x", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
const get = () => new Request("http://t/x");
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });

describe.skipIf(!url)("move-together moments and answers in the private store", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const current = async (t: string, member = "sophie") => {
    setNow(t);
    const { GET } = await import("../app/api/members/[id]/moment/route.ts");
    return S.CurrentMoment.parse(await (await GET(get(), id(member))).json());
  };
  const answerAt = async (t: string, body: S.AnswerMoment, member = "sophie") => {
    setNow(t);
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    return POST(post(body), id(member));
  };
  const answer = async (t: string, body: S.AnswerMoment) => S.AnswerResult.parse(await (await answerAt(t, body)).json());

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    await seedMomentFixtures(sql, true);
  });
  beforeEach(async () => {
    for (const t of ["booking", "invitation", "private_action", "private_answer", "private_memory", "private_mandate"]) await sql`delete from ${sql(t)}`;
    await sql`update member set incognito = false, sharing = true`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("stricter: the more careful level wins", () => {
    expect([stricter("carry_on", "ease_off"), stricter("see_doctor", "ease_off"), stricter("carry_on", "carry_on")]).toEqual(["ease_off", "see_doctor", "carry_on"]);
  });

  it("the seed stores the demo's moments whole: each one read back equals the fixture's", async () => {
    // Read from the store itself: through the route, unanswered cards would count as ignored proposals and the
    // companion would fall silent (companion.md, section 12, backing off), which the walk below covers.
    for (const f of fixtures) {
      const m = await findMoment(sql, "sophie", f.moment.id, f.moment.at);
      expect(m && S.Moment.parse(m)).toEqual(S.Moment.parse(f.moment));
    }
  });

  it("walking the demo, each card shows once, stops once answered, and the level follows her answers", async () => {
    const seen: [string, string | null, string][] = [];
    const look = async (t: string) => {
      const c = await current(t);
      seen.push([t, c.moment?.kind ?? null, c.level]);
    };
    await look("2026-12-02T12:25:00");
    await answer("2026-12-02T12:26:00", { momentId: "mo-sophie-1", choice: "yes" });
    await look("2026-12-02T12:27:00"); // answered: no card, and the morning's never comes back
    await look("2026-12-02T13:45:00");
    await answer("2026-12-02T13:47:00", { momentId: "mo-sophie-2", choice: "loved_it", words: "Loved it, my back is a bit stiff" });
    await look("2026-12-02T13:48:00");
    await look("2026-12-02T13:50:00");
    await answer("2026-12-02T13:52:00", { momentId: "mo-sophie-3", choice: "yes" });
    await look("2026-12-03T09:00:00");
    await look("2026-12-04T17:50:00");
    await look("2026-12-08T09:00:00");
    // Step 4: she agrees to the standing booking. Left unanswered too, it and Thursday's ignored walk would be two
    // ignored proposals in a row, and the companion would be silent until the 15th (section 12, backing off).
    await answer("2026-12-08T09:01:00", { momentId: "mo-sophie-5", choice: "yes" });
    await look("2026-12-14T09:00:00");
    expect(seen).toEqual([
      ["2026-12-02T12:25:00", "slow_start", "carry_on"],
      ["2026-12-02T12:27:00", null, "carry_on"],
      ["2026-12-02T13:45:00", "afterwards", "carry_on"],
      ["2026-12-02T13:48:00", null, "ease_off"],
      ["2026-12-02T13:50:00", "ease_off", "ease_off"],
      ["2026-12-03T09:00:00", "friend_going", "ease_off"], // within 48 hours of "stiff"
      ["2026-12-04T17:50:00", "dose_reached", "carry_on"], // ease off has lapsed
      ["2026-12-08T09:00:00", "standing_offer", "carry_on"],
      ["2026-12-14T09:00:00", "welcome_back", "carry_on"],
    ]);
    // The same levels as the fixture's, at each card's time.
    for (const [t, kind, level] of seen.filter(([, k]) => k)) expect([t, level]).toEqual([t, fixtures.find((f) => f.moment.kind === kind)!.level]);
  });

  it("every answer is kept with its level, and a red flag said later wins, and holds", async () => {
    await answer("2026-12-02T13:45:00", { momentId: "mo-sophie-2", choice: "loved_it" });
    const red = await answer("2026-12-02T13:46:00", { momentId: "mo-sophie-2", choice: "fine", words: "My left leg went numb on the way home" });
    expect([red.level, red.message]).toEqual(["see_doctor", say("seeDoctor")]);
    const rows = await sql`select moment_id, choice, words, level from private_answer order by at`;
    expect(rows.map((r) => [r.choice, r.level])).toEqual([["loved_it", "carry_on"], ["fine", "see_doctor"]]);
    expect(rows[1]!.words).toBe("My left leg went numb on the way home");
    expect(await latestCare(sql, "sophie", "2026-12-08T09:00:00")).toBe("see_doctor");
    expect(await current("2026-12-03T09:00:00")).toMatchObject({ level: "see_doctor", moment: null });
    // A plain yes afterwards doesn't lower it, and books nothing.
    const yes = await answer("2026-12-03T09:01:00", { momentId: "mo-sophie-4", choice: "yes" });
    expect([yes.level, yes.booking]).toEqual(["see_doctor", null]);
    expect(await sql`select * from booking`).toHaveLength(0);
  });

  it("ease off lasts 48 hours from the answer that brought it, whatever she answers in between", async () => {
    await answer("2026-12-02T13:47:00", { momentId: "mo-sophie-2", choice: "loved_it", words: "a bit stiff" });
    await answer("2026-12-02T13:52:00", { momentId: "mo-sophie-3", choice: "not_now" });
    expect(await latestCare(sql, "sophie", "2026-12-04T13:46:00")).toBe("ease_off");
    expect(await latestCare(sql, "sophie", "2026-12-04T13:48:00")).toBe("carry_on");
  });

  it("two days at 4 or lower is ease off, from her stored scores", async () => {
    await answer("2026-12-02T13:45:00", { momentId: "mo-sophie-2", choice: "fine", feeling: 4 });
    const thursday = await answer("2026-12-03T09:01:00", { momentId: "mo-sophie-4", choice: "not_now", feeling: 3 });
    expect(thursday.level).toBe("ease_off");
  });

  it("a red flag on a standing offer keeps the booking permission at ask", async () => {
    const result = await answer("2026-12-08T09:01:00", { momentId: "mo-sophie-5", choice: "yes", words: "my leg is numb" });
    expect(result).toMatchObject({ level: "see_doctor", message: say("seeDoctor"), booking: null });
    const { readMandate } = await import("../src/server/move-together-private.ts");
    expect((await readMandate(sql, "sophie")).find(e => e.action === "book")).toMatchObject({ level: "ask", standing: null });
  });

  it("withdrawn sharing hides both the offered friend and the friend on the session being replaced", async () => {
    await sql`update member set sharing = false where id = 'lea'`;
    expect((await current("2026-12-03T09:00:00")).moment).toBeNull();
    expect((await answerAt("2026-12-03T09:01:00", { momentId: "mo-sophie-4", choice: "yes" })).status).toBe(404);
    await sql`update member set sharing = true where id = 'lea'`;
    await sql`update member set incognito = true where id = 'marc'`;
    const at = "2026-12-02T13:50:00";
    expect(await findMoment(sql, "sophie", "mo-sophie-3", at)).toBeNull();
    expect((await answerAt(at, { momentId: "mo-sophie-3", choice: "yes" })).status).toBe(404);
  });

  it("no answer to a card that hasn't come yet, or to someone else's", async () => {
    expect((await answerAt("2026-12-02T12:00:00", { momentId: "mo-sophie-1", choice: "yes" })).status).toBe(404);
    expect((await answerAt("2026-12-02T12:30:00", { momentId: "mo-sophie-1", choice: "yes" }, "marc")).status).toBe(404);
  });

  it("stepping the clock back reopens a card, incognito shows none, and the reset keeps the scripted moments", async () => {
    await answer("2026-12-02T12:26:00", { momentId: "mo-sophie-1", choice: "not_now" });
    expect((await current("2026-12-02T12:25:30")).moment?.id).toBe("mo-sophie-1");
    await sql`update member set incognito = true where id = 'sophie'`;
    expect((await current("2026-12-02T12:25:30")).moment).toBeNull();
    await sql`update member set incognito = false`;
    await clearPrivate(sql);
    expect(await sql`select * from private_answer`).toHaveLength(0);
    expect((await current("2026-12-02T12:29:59")).moment?.id).toBe("mo-sophie-1");
    expect((await current("2026-12-02T12:30:00")).moment).toBeNull();
  });
});
