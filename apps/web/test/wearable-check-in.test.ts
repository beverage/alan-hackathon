import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow, type Provider } from "@base/core";
import { connect, db } from "@base/db";
import { CurrentMoment, AnswerResult } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { feed } from "../src/server/move-together-feed.ts";
import { dueEvents } from "../src/server/move-together-triggers.ts";
import { storeWearableContext, wordingStore } from "../src/server/move-together-private.ts";
import { wordDue } from "../src/server/move-together-wording.ts";
import { trendQuestion, type WearableDay } from "../src/server/wearable-check-in.ts";

const today = "2026-06-04", at = today + "T09:00:00";
const recorded = ["2026-06-01", "2026-06-02", "2026-06-03"];
function snapshots() {
  return recorded.map(day => {
    const metric = (actual: number, baseline: number) => ({
      last_observed_demo_day: day, last_observed_value: actual, on_last_complete_day: actual,
      mean_last_7_days: actual, observed_days_last_7: 6, median_previous_28_days: baseline, observed_days_previous_28: 20,
    });
    return { day, metrics: { steps: metric(3600, 6000), sleep_minutes: metric(325, 460), resting_hr_bpm: metric(72, 60) } };
  });
}

describe("personal wearable changes", () => {
  it("uses sustained daily readings and personal baselines, with no diagnosis or prescribed action", () => {
    expect(trendQuestion(snapshots(), today)).toBe("Over the last three days, your device recorded fewer steps, less sleep, and a higher resting heart rate compared with your usual. How do you feel today?");
  });

  it("ignores one noisy reading, missing days, missing baselines, stale records and inadequate coverage", () => {
    const days: WearableDay[] = snapshots();
    days[0]!.metrics.steps.on_last_complete_day = 6000;
    days[0]!.metrics.sleep_minutes.median_previous_28_days = null;
    days[0]!.metrics.resting_hr_bpm.observed_days_previous_28 = 5;
    expect(trendQuestion(days, today)).toBeNull();
    expect(trendQuestion(snapshots().slice(1), today)).toBeNull();
    expect(trendQuestion(snapshots(), "2026-06-05")).toBeNull();
  });
});

const url = process.env.TEST_DATABASE_URL;
const schema = `t_wear_check_${process.pid}`;
describe.skipIf(!url)("the private wearable check-in", () => {
  const sql = url ? connect(url, schema) : undefined!;
  const src = `U${"0".repeat(3)}9`;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    for (const [i, { day, metrics }] of snapshots().entries()) {
      await sql.begin(tx => storeWearableContext(tx, src, recorded[i+1] ?? today, day, {
        age_band: "fictional", device: "rehearsal", metrics,
        slow_week: { status: "insufficient_data", week_start_demo: recorded[0]!, known_from_demo: today,
          mon_tue_mean_steps: null, prior_comparable_weeks: 0, usual_mon_tue_mean_steps: null, ratio_to_usual: null },
      }, "lea"));
    }
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    await db().end();
  });

  it("waits for completed readings and daytime, offers one private check-in, and neither books nor pays on reply", async () => {
    const get = async (member: string, projector = false) => {
      const { GET } = await import("../app/api/members/[id]/moment/route.ts");
      const req = new Request("http://t", { headers: projector ? { "x-move-together-surface": "projector" } : {} });
      return CurrentMoment.parse(await (await GET(req, { params: Promise.resolve({ id: member }) })).json());
    };
    for (const t of ["2026-06-03T12:00:00", today + "T06:00:00"]) {
      setNow(t);
      await dueEvents(sql, recorded[0]! + "T00:00:00", t);
      expect((await get("lea")).moment).toBeNull();
    }
    setNow(at);
    await sql`update member set incognito = true where id = 'lea'`;
    await dueEvents(sql, today + "T08:59:00", at);
    expect((await get("lea")).moment).toBeNull();
    await sql`update member set incognito = false where id = 'lea'`;
    await Promise.all([dueEvents(sql, today + "T08:59:00", at), dueEvents(sql, today + "T08:59:00", at)]);
    const member = await get("lea");
    expect(member.level).toBe("carry_on");
    expect(member.moment).toMatchObject({ id: "wearable-check/lea/2026-06-01", session: null, action: null, feeling: true });
    expect((await get("lea", true)).moment).toBeNull();
    expect((await get("sophie")).moment).toBeNull();
    expect((await feed(sql, "sophie", at))?.items.some(item => item.text.includes("resting heart rate"))).toBe(false);
    let calls = 0;
    const model: Provider = { name: "recording", generate: async () => { calls++; return "irrelevant"; } };
    await wordDue(sql, model, wordingStore, today + "T08:59:00", at);
    expect(calls).toBe(0);
    const { POST } = await import("../app/api/members/[id]/answers/route.ts");
    const req = new Request("http://t", { method: "POST", body: JSON.stringify({ momentId: member.moment!.id, choice: "check_in", feeling: 7, words: "Busy week." }) });
    const result = AnswerResult.parse(await (await POST(req, { params: Promise.resolve({ id: "lea" }) })).json());
    expect(result).toMatchObject({ booking: null, actions: [], berries: 0, level: "carry_on" });
    await dueEvents(sql, today + "T08:59:00", at);
    expect((await get("lea")).moment).toBeNull();
  });
});
