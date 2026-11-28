import { setNow } from "@base/core";
import { connect, db } from "@base/db";
import { SayResult } from "@base/shared";
import { POST } from "../app/api/members/[id]/say/route.ts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { migrate, seed } from "../../../db/run.ts";
import { bookingCommand } from "../src/server/move-together-speech.ts";
import { listActions, recall } from "../src/server/move-together-private.ts";

const activities = [{ id: "pilates", label: "Pilates" }, { id: "yoga", label: "Yoga" }];
describe("booking consent", () => {
  it.each(["When is Pilates?", "I don't want Pilates", "Do I have Pilates?", "Book Pilates if Marc goes",
    "Book Pilates or yoga", "Book Pilates for Marc", "Book Pilates next year", "Book Pilates; actually don't",
    "Can I book Pilates?", "Don't book Pilates", "Could you explain how to book Pilates?"])("keeps %s read only", words => {
    expect(bookingCommand(words, activities)).toBeNull();
  });
  it("accepts an explicit booking command with supported constraints", () => {
    expect(bookingCommand("Can you book me yoga on Friday at 9:30?", activities)).toEqual({
      activity: activities[1], day: "friday", start: "09:30",
    });
  });
});
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("member speech service", () => {
  const schema = `t_speech_${process.pid}`;
  const sql = url ? connect(url, schema) : undefined!;
  const at = "2026-12-02T12:25:00";
  const ask = async (text: string) => {
    const req = new Request("http://test/say", { method: "POST", body: JSON.stringify({ text }) });
    return SayResult.parse(await (await POST(req, { params: Promise.resolve({ id: "sophie" }) })).json());
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
    setNow(at);
    await sql`delete from booking where member_id = 'sophie'`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    await db().end();
  });
  it("reports her own schedule and visible friend options, and only books an unambiguous request", async () => {
    expect((await ask("What have I booked this week?"))?.message).toContain("no matching upcoming booking");
    const question = await ask("When is Pilates on Friday?");
    expect(question?.message).toMatch(/17:00/);
    expect((await ask("I don't want Pilates"))?.actions).toEqual([]);
    const choose = await ask("Can you book me Pilates on Friday?");
    expect(choose?.message).toContain("Which session");
    expect(await listActions(sql, "sophie", at)).toEqual([]);
    const booked = await ask("Book Pilates on Friday at 17:00");
    expect(booked?.actions).toMatchObject([{ action: "book", outcome: "done", sessionId: "c08-s3@2026-12-04" }]);
    expect((await ask("Do I have Pilates Friday?"))?.message).toContain("17:00");
    await sql`update member set sharing = false where id = 'marc'`;
    expect((await ask("When could I go with Marc?"))?.message).toContain("couldn’t find");
  });
  it("learns the time correction separately from the activity, and offers quiet controls", async () => {
    const before = await recall(sql, "sophie", at);
    await ask("I like Pilates. It's the 12:30 slot that doesn't work");
    const after = await recall(sql, "sophie", at);
    expect(after.weights.activity).toEqual(before.weights.activity);
    expect(after.weights.hour["12:30"]).toBeLessThan(before.weights.hour["12:30"] ?? 0);
    expect((await ask("quiet this week"))?.message).toContain("Incognito");
  });
  it("keeps a spoken red flag in effect on a later explicit booking", async () => {
    expect((await ask("My leg is numb")).level).toBe("see_doctor");
    setNow("2026-12-02T12:26:00");
    const booking = await ask("Book Pilates on Friday at 12:30");
    expect(booking.actions).toMatchObject([{ action: "book", outcome: "refused", reason: "see_doctor" }]);
    expect((await ask("When is Pilates on Friday?")).message).toContain("couldn’t find");
  });
});
