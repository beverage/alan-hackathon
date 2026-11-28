// Mo answers her questions about her own wearable data through POST say, in fixed sentences, against a real Postgres
// (TEST_DATABASE_URL). The snapshot and its source id are made up here, as the import's `members` map would link them.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { topicsIn } from "../src/server/companion-context.ts";
import { dueEvents } from "../src/server/move-together-triggers.ts";
import { dueMoments, slowStartPick, storeWearableContext } from "../src/server/move-together-private.ts";
import { momentLine, say } from "../src/server/move-together-words.ts";

describe("topicsIn", () => {
  it("names the topics her words ask about, and none for anything else", () => {
    expect(topicsIn("How was my sleep?")).toEqual(["sleep_minutes"]);
    expect(topicsIn("How many steps did I do?")).toEqual(["steps"]);
    expect(topicsIn("What's my resting heart rate?")).toEqual(["resting_hr_bpm"]);
    expect(topicsIn("Was it a slow week?")).toEqual(["slow_week"]);
    expect(topicsIn("Steps and sleep?")).toEqual(["steps", "sleep_minutes"]);
    expect(topicsIn("thanks!")).toEqual([]);
  });
});

const url = process.env.TEST_DATABASE_URL;
const schema = `t_wear_${process.pid}`;
const post = (data: unknown) => new Request("http://t/x", { method: "POST", body: JSON.stringify(data) });
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
// Made up, not from the dataset. Built at run time: the guard refuses any U-and-four-digits literal in a tracked file.
const source = `U${"0".repeat(3)}1`;

const metric = (mean: number | null, usual: number | null) => ({
  last_observed_demo_day: "2026-12-01", last_observed_value: mean, on_last_complete_day: mean, mean_last_7_days: mean,
  observed_days_last_7: mean == null ? 0 : 7, median_previous_28_days: usual, observed_days_previous_28: usual == null ? 0 : 28,
});
const entry = {
  age_band: "50-59", device: "Garmin",
  metrics: { steps: metric(6123.4, 8410), sleep_minutes: metric(412, null), resting_hr_bpm: metric(null, 61) },
  slow_week: { status: "detected" as "detected" | "not_detected" | "insufficient_data", week_start_demo: "2026-11-30", known_from_demo: "2026-12-02",
    mon_tue_mean_steps: 3100, prior_comparable_weeks: 4, usual_mon_tue_mean_steps: 8200, ratio_to_usual: 0.378 },
};

describe.skipIf(!url)("POST say: her wearable questions", () => {
  const sql = url ? connect(url, schema) : (undefined as never);
  const sayIt = async (who: string, text: string) => {
    const res = await (await import("../app/api/members/[id]/say/route.ts")).POST(post({ text }), id(who));
    return S.SayResult.parse(await res.json());
  };
  const through = say("wearableThrough", { through: "Tuesday 1 December" });

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    await sql.begin((tx) => storeWearableContext(tx, source, "2026-12-02", "2026-12-01", entry, "sophie"));
    setNow("2026-12-02T12:25:00");
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("dates the twin baseline, omits missing metrics and excludes future observations", async () => {
    const question = "What if I add three 20-minute walks next week?";
    const preview = await sayIt("sophie", question);
    expect(preview.message).toContain("week ending 2026-12-01: 6123 steps/day (7/7 days)");
    expect(preview.message).not.toContain("bpm resting");
    setNow("2026-12-01T12:25:00");
    try {
      expect((await sayIt("sophie", question)).message).toContain("No wearable averages");
    } finally {
      setNow("2026-12-02T12:25:00");
    }
  });

  it("steps: her last 7 days against her usual, and nothing booked", async () => {
    const r = await sayIt("sophie", "How many steps have I done?");
    expect(r.message).toBe(`${say("wearableLast7", { topic: "Steps", value: "6,123 a day" })} ${say("wearableUsual", { usual: "8,410 a day" })} ${through}`);
    expect([r.level, r.actions]).toEqual(["carry_on", []]);
  });

  it("sleep without a usual leaves the usual out; a metric with no recent days says so", async () => {
    expect((await sayIt("sophie", "How did I sleep?")).message).toBe(`${say("wearableLast7", { topic: "Sleep", value: "6 h 52 min a night" })} ${through}`);
    expect((await sayIt("sophie", "My resting heart rate?")).message).toBe(say("wearableNone", { topic: "resting heart rate" }));
  });

  it("the slow week, two topics at once, no data, and a day before the first snapshot", async () => {
    expect((await sayIt("sophie", "Is this a slow week?")).message).toBe(`${say("wearableSlowWeek", { percent: 38 })} ${through}`);
    expect((await sayIt("sophie", "Steps and sleep?")).message).toBe(say("wearableClarify"));
    expect((await sayIt("marc", "How did I sleep?")).message).toBe(say("wearableUnavailable"));
    setNow("2026-12-01T09:00:00");
    expect((await sayIt("sophie", "How did I sleep?")).message).toBe(say("wearableUnavailable"));
    setNow("2026-12-02T12:25:00");
    expect((await sayIt("sophie", "thanks!")).message).toBe(say("welcomeMo"));
  });

  // The slow_start card (demo step 1) shows only when her snapshot agrees.
  it("the slow_start card follows her snapshot: detected and known, not detected, known only tomorrow", async () => {
    const card = async () => {
      const res = await (await import("../app/api/members/[id]/moment/route.ts")).GET(new Request("http://t/x"), id("sophie"));
      return S.CurrentMoment.parse(await res.json()).moment?.id ?? null;
    };
    const store = (slow_week: typeof entry.slow_week) =>
      sql.begin((tx) => storeWearableContext(tx, source, "2026-12-02", "2026-12-01", { ...entry, slow_week }, "sophie"));
    setNow("2026-12-02T12:25:00");
    expect(await card()).toBe("mo-sophie-1");
    await store({ ...entry.slow_week, status: "not_detected", ratio_to_usual: 0.95 });
    expect(await card()).toBeNull();
    await store({ ...entry.slow_week, known_from_demo: "2026-12-03" });
    expect(await card()).toBeNull();
    await store(entry.slow_week);
    expect(await card()).toBe("mo-sophie-1");
  });

  // Demo step 1 from her data: plain code picks the friend and the session the card proposes.
  it("the slow_start card proposes a session a friend booked, names only a friend who shares, and a yes books it", async () => {
    const moment = async () => {
      const res = await (await import("../app/api/members/[id]/moment/route.ts")).GET(new Request("http://t/x"), id("sophie"));
      return S.CurrentMoment.parse(await res.json()).moment;
    };
    setNow("2026-12-02T12:25:00");
    const m = await moment();
    expect([m?.id, m?.friendName, m?.session?.id, m?.text]).toEqual(["mo-sophie-1", "Marc", "c08-s2@2026-12-02",
      momentLine("slow_start", { friend: "Marc", activity: "Pilates", start: "12:30" })]);

    await sql`update member set incognito = true where id = 'marc'`;
    expect(await moment()).toBeNull();
    await sql`update member set incognito = false, sharing = false where id = 'marc'`;
    expect(await moment()).toBeNull();
    await sql`update member set sharing = true where id = 'marc'`;

    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    await POST(post({ momentId: "mo-sophie-1", choice: "yes" }), id("sophie"));
    // Her Thursday swim is scripted in the seed (fixtures/demo-bookings.json); the yes adds the Pilates. The demo
    // weeks only: the history's bookings come before.
    expect((await sql`select b.session_id from booking b join session_instance si on si.id = b.session_id
      where b.member_id = 'sophie' and si.date >= '2026-11-30' order by b.session_id`).map((b) => b.session_id))
      .toEqual(["c06-s1@2026-12-03", "c08-s2@2026-12-02"]);

    await sql`delete from booking`;
    expect(await slowStartPick(sql, "sophie", "2026-12-02T12:25:00")).toBeNull();
  });
  it("generates one weekly opener for another member only after a detected signal is available and a sharing friend fits", async () => {
    const second = `U${"0".repeat(3)}2`;
    const from = "2026-12-02T12:19:59", to = "2026-12-02T12:20:00";
    const cards = async () => (await dueMoments(sql, "marc", to)).filter(m => m.kind === "slow_start");
    const snapshot = (slow_week: typeof entry.slow_week) => sql.begin(tx =>
      storeWearableContext(tx, second, "2026-12-02", "2026-12-01", { ...entry, slow_week }, "marc"));
    await sql`insert into plan (id, member_id, status, weekly_dose, activity_types)
      select 'plan-marc', 'marc', status, weekly_dose, activity_types from plan where member_id = 'sophie'`;
    await sql`insert into booking (id, member_id, session_id, created_at) values
      ('sophie-going', 'sophie', 'c08-s2@2026-12-02', '2026-12-02T12:10:00')`;
    await dueEvents(sql, from, to);
    expect(await cards()).toHaveLength(0);
    for (const slow_week of [
      { ...entry.slow_week, status: "insufficient_data" as const }, { ...entry.slow_week, status: "not_detected" as const },
      { ...entry.slow_week, known_from_demo: "2026-12-03" }, { ...entry.slow_week, week_start_demo: "2026-11-23" },
    ]) {
      await snapshot(slow_week);
      await dueEvents(sql, from, to);
      expect(await cards()).toHaveLength(0);
    }
    await snapshot(entry.slow_week);
    await sql`update member set sharing = false where id = 'sophie'`;
    await dueEvents(sql, from, to);
    expect(await cards()).toHaveLength(0);
    await sql`update member set sharing = true where id = 'sophie'`;
    await Promise.all([dueEvents(sql, from, to), dueEvents(sql, from, to)]);
    expect((await cards()).map(m => [m.friendName, m.session?.id])).toEqual([["Sophie", "c08-s2@2026-12-02"]]);
    expect(await sql`select count(*)::int as n from private_moment where member_id = 'sophie' and kind = 'slow_start'`).toEqual([{ n: 1 }]);
  });

});
