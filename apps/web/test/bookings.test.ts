// POST /api/bookings through the real route and a real Postgres (TEST_DATABASE_URL), on the seeded demo week.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { setNow } from "@base/core";
import { connect } from "@base/db";
import { BookingCreated } from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_book_${process.pid}`;
const PILATES = "c08-s2@2026-12-02"; // Wednesday 12:30, 12 €, 7 spots

describe.skipIf(!url)("POST /api/bookings", () => {
  const admin = url ? connect(url, schema) : (undefined as never);
  const book = async (memberId: string, sessionId: string) => {
    const { POST } = await import("../app/api/bookings/route.ts");
    const res = await POST(new Request("http://t/api/bookings", { method: "POST", body: JSON.stringify({ memberId, sessionId }) }));
    return { status: res.status, body: await res.json() };
  };
  const spots = async (id: string) => (await admin`select spots_left from session_instance where id = ${id}`)[0]!.spots_left;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(admin, schema);
    await seed(admin);
    await admin`update pair_streak set multiplier = 1.2 where a = 'marc' and b = 'sophie'`;
    await admin`update pair_streak set multiplier = 1.3 where a = 'lea' and b = 'sophie'`;
    setNow("2026-12-02T12:00:00");
  });
  afterAll(async () => {
    setNow(null);
    await admin.unsafe(`drop schema if exists "${schema}" cascade`);
    await admin.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("books alone: 10 Berries, the price, and who will see it", async () => {
    const r = await book("marc", PILATES);
    expect(r.status).toBe(201);
    expect(BookingCreated.parse(r.body)).toMatchObject({
      booking: { id: `bk-marc-${PILATES}`, memberId: "marc", sessionId: PILATES, createdAt: "2026-12-02T12:00:00", source: "app" },
      friendsGoing: [],
      expected: { amount: 10, formula: "10 for showing up" },
      price: "12 € paid at the club",
      friendsWillSee: "Sophie will see that you're going. Nobody sees why.",
    });
    expect(await spots(PILATES)).toBe(6);
  });

  it("books with a friend going: 10 × their multiplier", async () => {
    const r = await book("sophie", PILATES);
    expect(r.status).toBe(201);
    expect(r.body).toMatchObject({
      friendsGoing: ["Marc"],
      expected: { multiplier: 1.2, amount: 12, formula: "10 × 1.2 with Marc" },
      friendsWillSee: "Léa and Marc will see that you're going. Nobody sees why.",
    });
  });

  it("booking again changes nothing and answers 200", async () => {
    const r = await book("sophie", PILATES);
    expect(r.status).toBe(200);
    expect(r.body.booking.createdAt).toBe("2026-12-02T12:00:00");
    expect(await spots(PILATES)).toBe(5);
  });

  it("in a group, each member gets the highest multiplier among her own friends there", async () => {
    const lea = await book("lea", PILATES); // Léa's only friend there is Sophie: Marc and Léa aren't friends
    expect(lea.body).toMatchObject({ friendsGoing: ["Sophie"], expected: { amount: 13, formula: "10 × 1.3 with Sophie" } });
    const sophie = await book("sophie", PILATES);
    expect(sophie.body).toMatchObject({ friendsGoing: ["Léa", "Marc"], expected: { amount: 13, formula: "10 × 1.3 with Léa" } });
  });

  it("a friend with sharing off or incognito isn't counted, and an incognito member is seen by nobody", async () => {
    await admin`update member set sharing = false where id = 'marc'`;
    expect((await book("sophie", PILATES)).body.friendsGoing).toEqual(["Léa"]);
    await admin`update member set sharing = true where id = 'marc'`;
    await admin`update member set incognito = true where id = 'lea'`;
    expect((await book("sophie", PILATES)).body.friendsGoing).toEqual(["Marc"]);
    expect((await book("lea", PILATES)).body.friendsWillSee).toBe("Nobody sees that you're going.");
    await admin`update member set incognito = false where id = 'lea'`;
  });

  it("pays nothing for a session beyond the week's dose", async () => {
    await admin`update plan set status = 'approved', weekly_dose = 1 where member_id = 'sophie'`;
    const r = await book("sophie", "c12-s2@2026-12-03");
    expect(r.status).toBe(201);
    expect(r.body.expected).toMatchObject({ amount: 0, formula: "Beyond this week's dose, so no Berries" });
  });

  it("refuses a session that has started or is full, and unknown ids", async () => {
    expect(await book("marc", "c08-s1@2026-11-30")).toMatchObject({ status: 409, body: { error: "This session has already started." } });
    await admin`update session_instance set spots_left = 0 where id = 'c06-s1@2026-12-03'`;
    expect(await book("marc", "c06-s1@2026-12-03")).toMatchObject({ status: 409, body: { error: "This session is full." } });
    expect((await book("nobody", PILATES)).status).toBe(404);
    expect((await book("marc", "nope@2026-12-02")).status).toBe(404);
  });

  it("refuses a bad body with 400", async () => {
    const { POST } = await import("../app/api/bookings/route.ts");
    expect((await POST(new Request("http://t/api/bookings", { method: "POST", body: "{}" }))).status).toBe(400);
  });
});
