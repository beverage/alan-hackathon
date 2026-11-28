// The mandate routes against a real Postgres (TEST_DATABASE_URL): companion.md, section 12, check 2, and demo steps 4
// and 5 up to the standing booking being set. A level she sets is the one act() then reads.
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { connect } from "@base/db";
import * as S from "@base/shared";
import { migrate, seed } from "../../../db/run.ts";
import { MANDATE_DEFAULTS } from "../src/server/move-together-delegate.ts";
import { clearPrivate, mandateLevel } from "../src/server/move-together-private.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_mandate_${process.pid}`;
const id = (v: string) => ({ params: Promise.resolve({ id: v }) });
const patch = (data: unknown) => new Request("http://t/x", { method: "PATCH", body: JSON.stringify(data) });
const get = () => new Request("http://t/x");

describe.skipIf(!url)("move-together mandate routes", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  const route = () => import("../app/api/members/[id]/mandate/route.ts");
  const read = async (m = "sophie") => S.Mandate.parse(await (await (await route()).GET(get(), id(m))).json());
  const set = async (data: unknown, m = "sophie") => (await route()).PATCH(patch(data), id(m));
  const book = (m: S.Mandate) => m.entries.find((e) => e.action === "book")!;

  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    await sql`delete from private_mandate`;
  });
  afterAll(async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    const { db } = await import("@base/db");
    await db().end();
  });

  it("with nothing set, she reads the defaults", async () => {
    expect(await read()).toEqual({ memberId: "sophie", entries: MANDATE_DEFAULTS });
  });

  it("step 5: book at auto with Marc on Wednesday Pilates is stored, labelled, and what act() reads", async () => {
    const res = await set({ action: "book", level: "auto", standing: { patternId: "c08-s2", friendId: "marc" } });
    expect(res.status).toBe(200);
    expect(book(S.Mandate.parse(await res.json()))).toEqual({
      action: "book", level: "auto", canRaise: true,
      standing: { patternId: "c08-s2", friendId: "marc", label: "Every week: Pilates with Marc, Wednesday 12:30" },
    });
    expect(book(await read())).toMatchObject({ level: "auto", standing: { patternId: "c08-s2" } });
    expect(await mandateLevel(sql, "sophie", "book")).toBe("auto");
    expect(book(await read("marc")).level).toBe("ask"); // hers only

    // Back to "ask me first" clears the standing booking.
    await set({ action: "book", level: "ask" });
    expect(book(await read())).toMatchObject({ level: "ask", standing: null });
  });

  it("never, then the reset puts the defaults back", async () => {
    await set({ action: "release_spot", level: "never" });
    expect(await mandateLevel(sql, "sophie", "release_spot")).toBe("never");
    await clearPrivate(sql);
    expect(await read()).toEqual({ memberId: "sophie", entries: MANDATE_DEFAULTS });
  });

  it("refuses what can't be set, a standing booking that isn't hers to make, and an unknown member", async () => {
    expect((await set({ action: "spend_berries", level: "auto" })).status).toBe(403);
    expect((await set({ action: "contact_doctor", level: "ask" })).status).toBe(403);
    expect((await set({ action: "book", level: "ask", standing: { patternId: "c08-s2", friendId: null } })).status).toBe(400);
    expect((await set({ action: "book", level: "auto", standing: { patternId: "nope", friendId: null } })).status).toBe(400);
    expect((await set({ action: "book", level: "auto", standing: { patternId: "c08-s2", friendId: "claire" } })).status).toBe(400);
    expect((await set({ action: "book", level: "ask" }, "nobody")).status).toBe(404);
    expect(await sql`select * from private_mandate`).toHaveLength(0);
  });
});
