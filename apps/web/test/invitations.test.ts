// Invitations through the real routes and a real Postgres (TEST_DATABASE_URL): spec 3, checks 3, 4 and 8.
// The seed: Sophie is friends with Marc and with Léa (who aren't friends); Sophie's plan rests on Sundays.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { MemberHome } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { hasHealthWord } from "../src/server/move-together-words.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_inv_${process.pid}`;
const WED_PILATES = "c08-s2@2026-12-02"; // Wednesday 12:30
const FRI_PILATES = "c08-s3@2026-12-04"; // Friday 17:00
const THU_OTHER = "c12-s2@2026-12-03"; // Thursday 16:00, not Pilates

describe.skipIf(!url)("invitations", () => {
  const sql = url ? connect(url, schema) : (undefined as never);
  const params = (p: Record<string, string>) => ({ params: Promise.resolve(p) as never });
  const book = async (memberId: string, sessionId: string) => {
    const { POST } = await import("../app/api/bookings/route.ts");
    return (await POST(new Request("http://t/api/bookings", { method: "POST", body: JSON.stringify({ memberId, sessionId }) }))).status;
  };
  const home = async (id: string) => {
    const { GET } = await import("../app/api/members/[id]/home/route.ts");
    return MemberHome.parse(await (await GET(new Request("http://t"), params({ id }))).json()).invitations;
  };
  const decline = async (id: string, invitationId: string) => {
    const { POST } = await import("../app/api/members/[id]/invitations/[invitationId]/decline/route.ts");
    return POST(new Request("http://t", { method: "POST" }), params({ id, invitationId }));
  };
  const cards = () => sql`select for_member, about_member, session_id, state from invitation order by at, id`;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow("2026-12-02T09:00:00");
    await sql`delete from booking`;
    await sql`delete from invitation`;
    await sql`update member set sharing = true, incognito = false`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("check 3: a booking puts a card on each friend's Home, in fixed words with no health word", async () => {
    expect(await book("sophie", WED_PILATES)).toBe(201);
    const [card, ...more] = await home("marc");
    expect(more).toEqual([]);
    expect(card).toMatchObject({
      forMember: "marc", aboutMember: "sophie", sessionId: WED_PILATES, state: "shown", friendName: "Sophie",
      activity: "Pilates", start: "12:30", text: "Sophie is going to Pilates today at 12:30. Join if you're up for it",
    });
    expect(hasHealthWord(card!.text)).toBe(false);
    expect((await home("lea")).map((i) => i.sessionId)).toEqual([WED_PILATES]);
  });

  it("joining is booking: her card is answered, and nobody already booked is invited", async () => {
    await book("sophie", WED_PILATES);
    await book("marc", WED_PILATES);
    expect(await home("marc")).toEqual([]);
    expect(await home("sophie")).toEqual([]);
    expect(await cards()).toContainEqual({ for_member: "marc", about_member: "sophie", session_id: WED_PILATES, state: "joined" });
  });

  it("none from a booker in incognito or with sharing off", async () => {
    await sql`update member set incognito = true where id = 'sophie'`;
    await book("sophie", WED_PILATES);
    await sql`update member set incognito = false, sharing = false where id = 'sophie'`;
    await book("sophie", FRI_PILATES);
    expect(await cards()).toEqual([]);
  });

  it("none on one of her plan's rest days", async () => {
    const [sunday] = await sql`select id from session_instance where date = '2026-12-06' order by id limit 1`;
    await book("marc", sunday!.id);
    expect(await cards()).toEqual([]);
  });

  it("at most one invitation a day", async () => {
    await book("sophie", WED_PILATES);
    await book("sophie", THU_OTHER);
    expect((await cards()).filter((c) => c.for_member === "marc").map((c) => c.session_id)).toEqual([WED_PILATES]);
  });

  it("Not this week: that activity isn't offered again until Monday, other activities are", async () => {
    await book("sophie", WED_PILATES);
    const [card] = await home("marc");
    expect((await decline("marc", card!.id)).status).toBe(200);
    expect(await home("marc")).toEqual([]);
    setNow("2026-12-03T09:00:00");
    await book("sophie", FRI_PILATES);
    expect(await home("marc")).toEqual([]);
    await book("sophie", THU_OTHER);
    expect((await home("marc")).map((i) => i.sessionId)).toEqual([THU_OTHER]);
  });

  it("one open card at a time: a newer one waits until the open one is answered", async () => {
    await book("marc", THU_OTHER);
    setNow("2026-12-03T08:00:00");
    await book("lea", FRI_PILATES);
    const [first] = await home("sophie");
    expect([first?.aboutMember, (await cards()).filter((c) => c.for_member === "sophie").length]).toEqual(["marc", 2]);
    await decline("sophie", first!.id);
    expect((await home("sophie")).map((i) => [i.aboutMember, i.text])).toEqual([
      ["lea", "Léa is going to Pilates on Friday at 17:00. Join if you're up for it"],
    ]);
  });

  it("check 8: a friend who turns sharing off disappears from the card", async () => {
    await book("sophie", WED_PILATES);
    expect((await home("marc")).length).toBe(1);
    await sql`update member set sharing = false where id = 'sophie'`;
    expect(await home("marc")).toEqual([]);
  });

  it("refuses to decline someone else's card", async () => {
    await book("sophie", WED_PILATES);
    const [card] = await home("marc");
    expect((await decline("lea", card!.id)).status).toBe(404);
  });
});
