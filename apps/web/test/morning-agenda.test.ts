import { setNow, type Provider } from "@base/core";
import { connect, db } from "@base/db";
import { AnswerResult, CurrentMoment, SayResult } from "@base/shared";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrate, seed } from "../../../db/run.ts";
import { POST as speak } from "../app/api/members/[id]/say/route.ts";
import { GET as moment } from "../app/api/members/[id]/moment/route.ts";
import { POST as answer } from "../app/api/members/[id]/answers/route.ts";
import { dueEvents } from "../src/server/move-together-triggers.ts";
import { wordDue } from "../src/server/move-together-wording.ts";
import { clearPrivate, remember, wordingStore } from "../src/server/move-together-private.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_agenda_${process.pid}`;
const previous = "2026-12-02T20:00:00", morning = "2026-12-03T08:30:00";
const post = (value: unknown) => new Request("http://t", { method: "POST", body: JSON.stringify(value) });
const id = { params: Promise.resolve({ id: "sophie" }) };

describe.skipIf(!url)("opt-in morning agenda on the existing member routes", () => {
  const sql = url ? connect(url, schema) : undefined!;
  const say = async (text: string) => SayResult.parse(await (await speak(post({ text }), id)).json());
  const read = async (projector = false) => CurrentMoment.parse(await (await moment(new Request("http://t", {
    headers: projector ? { "x-move-together-surface": "projector" } : undefined,
  }), id)).json()).moment;
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    await clearPrivate(sql);
    await sql`delete from pause`;
    await sql`update member set incognito = false`;
    setNow(previous);
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    await db().end();
  });

  it("a one-off greeting, a question or an out-of-hours request does not subscribe", async () => {
    expect((await say("Good morning")).message).toContain("Turn on my morning agenda");
    await say("Can I turn on my morning agenda?");
    expect((await say("Turn on my morning agenda at 06:00")).message).toContain("08:00");
    setNow(morning);
    await dueEvents(sql, previous, morning);
    expect(await read()).toBeNull();
  });

  it("delivers at the selected time with actual bookings and attendance, once, only for the member", async () => {
    expect((await say("Turn on my morning agenda at 08:30")).message).toContain("08:30");
    setNow("2026-12-03T08:29:59");
    await dueEvents(sql, previous, "2026-12-03T08:29:59");
    expect(await read()).toBeNull();
    setNow(morning);
    await Promise.all([dueEvents(sql, "2026-12-03T08:29:59", morning), dueEvents(sql, "2026-12-03T08:29:59", morning)]);
    const card = await read();
    expect(card?.text).toMatch(/target is 3.*checked in to 0.*14:30.*Swimming/s);
    expect(card?.action).toBeNull();
    expect(await read(true)).toBeNull();
    let calls = 0;
    const model: Provider = { name: "recording", generate: async () => { calls++; return "irrelevant"; } };
    await wordDue(sql, model, wordingStore, "2026-12-03T08:29:59", morning);
    expect(calls).toBe(0);
    expect(await sql`select 1 from private_moment where id = ${card!.id}`).toHaveLength(1);
    const result = AnswerResult.parse(await (await answer(post({ momentId: card!.id, choice: "turn_off" }), id)).json());
    expect(result.message).toContain("agenda is off");
    expect(result).toMatchObject({ booking: null, berries: 0, actions: [] });
    expect(await read()).toBeNull();
    await dueEvents(sql, "2026-12-04T08:29:59", "2026-12-04T08:30:00");
    expect(await sql`select 1 from private_moment where id = 'morning-agenda/sophie/2026-12-04'`).toHaveLength(0);
  });

  it("offers one private step for a chosen goal, updates an open card on edits, and stops after completion", async () => {
    await say("Set my mental goal to take a quiet break 1 day a week");
    expect((await say("Good morning")).message).toContain("take a quiet break");
    await dueEvents(sql, "2026-12-03T08:29:59", morning);
    expect(await read()).toBeNull();
    await say("Set my social goal to reconnect with a friend 2 days a week");
    await say("Turn on my morning agenda at 08:30");
    setNow(morning);
    const before = await sql`select id from invitation order by id`;
    await dueEvents(sql, "2026-12-03T08:29:59", morning);
    const card = await read();
    expect(card?.text.match(/you can say “I completed/g)).toHaveLength(1);
    expect(await read(true)).toBeNull();
    const stored = await sql<{text: string}[]>`select text from private_moment where id = ${card!.id}`;
    expect(stored[0]!.text).not.toMatch(/quiet break|reconnect|my social goal|my mental goal/);
    await say("Set my social goal to visit the place I chose 2 days a week");
    await say("Set my mental goal to try my own routine 1 day a week");
    const custom = (await read())?.text;
    expect(custom).toMatch(/Would you like to review your (mental|social) goal today/);
    expect(custom).not.toMatch(/place I chose|try my own routine|I completed|quick hello|phone down/);
    await say("Set my mental goal to take a quiet break 1 day a week");
    await say("Remove my social goal");
    expect((await read())?.text).toContain("take a quiet break");
    expect((await read())?.text).not.toContain("reconnect");
    await say("I completed my mental goal today");
    expect((await read())?.text).not.toContain("take a quiet break");
    setNow("2026-12-04T09:00:00");
    expect((await say("Good morning")).message).not.toContain("take a quiet break");
    expect(await sql`select id from invitation order by id`).toEqual(before);
  });

  it("offers at most two available options using her preferences on a free day, and stops at her goal", async () => {
    setNow("2026-12-02T08:30:00");
    await remember(sql, "sophie", { kind: "loved_it", activity: "pilates" }, "2026-12-01T10:00:00", "liked");
    const before = await sql`select session_id from booking where member_id = 'sophie' order by session_id`;
    const summary = (await say("Good morning")).message;
    const options = summary.split("\n").filter(line => line.startsWith("•"));
    expect(summary).toContain("available to book");
    expect(options.length).toBeGreaterThan(0);
    expect(options.length).toBeLessThanOrEqual(2);
    expect(options[0]).toContain("Pilates");
    expect(await sql`select session_id from booking where member_id = 'sophie' order by session_id`).toEqual(before);
    try {
      await sql`update plan set weekly_dose = 1 where member_id = 'sophie'`;
      await sql`insert into check_in (id, member_id, session_id, at, method)
        values ('agenda-attended', 'sophie', 'c08-s1@2026-11-30', '2026-11-30T18:30:00', 'qr')`;
      const complete = (await say("Good morning")).message;
      expect(complete).toMatch(/target is 1.*checked in to 1/);
      expect(complete).not.toContain("available to book");
    } finally {
      await sql`delete from check_in where id = 'agenda-attended'`;
      await sql`update plan set weekly_dose = 3 where member_id = 'sophie'`;
    }
  });

  it("refreshes an open agenda when an offered session starts, fills up or becomes her booking", async () => {
    const before = "2026-12-02T08:29:59", at = "2026-12-02T08:30:00";
    setNow(before);
    await say("Turn on my morning agenda at 08:30");
    try {
      await sql`insert into session_instance (id, activity, date, start, name, area, spots_left, price_eur, duration_min) values
        ('agenda-early', 'pilates', '2026-12-02', '08:45', 'Garden Hall', 'test-early', 29, 0, 10),
        ('agenda-later', 'pilates', '2026-12-02', '19:15', 'Park Hall', 'test-later', 28, 0, 10)`;
      // Make these two slots preferred over the other seeded sessions.
      await remember(sql, "sophie", { kind: "loved_it", activity: "pilates" }, before, "pilates-option");
      setNow(at);
      await dueEvents(sql, before, at);
      const initial = await read();
      expect(initial?.text).toContain("test-early");
      setNow("2026-12-02T08:46:00");
      expect((await read())?.text).not.toContain("test-early");
      expect((await read())?.text).toContain("test-later");
      await sql`update session_instance set spots_left=0 where id='agenda-later'`;
      expect((await read())?.text).not.toContain("test-later");
      await sql`update session_instance set spots_left=8 where id='agenda-later'`;
      await sql`insert into booking (id, member_id, session_id, created_at)
        values ('booked-agenda-option','sophie','agenda-later','2026-12-02T08:46:00')`;
      const booked = await read();
      expect(booked?.text).toContain("test-later");
      expect(booked?.text).not.toContain("available to book");
      expect(booked?.id).toBe(initial!.id);
    } finally {
      await sql`delete from session_instance where id in ('agenda-early', 'agenda-later')`;
    }
  });

  it("gives the existing friend proposal priority, skips pauses and incognito, and honors a spoken opt-out", async () => {
    await say("Turn on my morning agenda");
    setNow("2026-12-03T09:00:00");
    await dueEvents(sql, "2026-12-03T08:59:59", "2026-12-03T09:00:00");
    expect((await read())?.kind).toBe("friend_going");
    expect(await sql`select 1 from private_moment where id like 'morning-agenda/%'`).toHaveLength(0);
    await sql`insert into pause (member_id, week, set_by) values ('sophie', '2026-11-30', 'member')`;
    await dueEvents(sql, "2026-12-05T08:59:59", "2026-12-05T09:00:00");
    await sql`delete from pause`;
    await sql`update member set incognito = true where id = 'sophie'`;
    await dueEvents(sql, "2026-12-06T08:59:59", "2026-12-06T09:00:00");
    await sql`update member set incognito = false where id = 'sophie'`;
    expect((await say("Stop my morning agenda")).message).toContain("agenda is off");
    await dueEvents(sql, "2026-12-07T08:59:59", "2026-12-07T09:00:00");
    expect(await sql`select 1 from private_moment where id like 'morning-agenda/%'`).toHaveLength(0);
  });
});
