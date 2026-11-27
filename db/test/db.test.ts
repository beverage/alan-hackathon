// Needs a real Postgres: set TEST_DATABASE_URL (CI does). Skipped otherwise, and reported as skipped.
import { afterAll, describe, expect, it } from "vitest";
import { connect } from "../client.ts";
import { demoUsers, migrate, reset, seed, setup } from "../run.ts";

const url = process.env.TEST_DATABASE_URL;
const schema = `t_db_${process.pid}`;

describe.skipIf(!url)("database layer", () => {
  const sql = url ? connect(url, schema) : (undefined as never); // the body runs even when skipped
  afterAll(async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
  });

  it("migrates twice without error, then seeds", async () => {
    await migrate(sql, schema);
    await migrate(sql, schema);
    await seed(sql);
    const users = await sql`select id from app_user order by id`;
    expect(users.map((u) => u.id)).toEqual(expect.arrayContaining(demoUsers.map((u) => u.id))); // a pack may add more
  });

  it("writes and reads a row", async () => {
    await sql`insert into note (user_id, text, created_at) values ('u1', 'hello', '2026-12-02T12:25:00')`;
    const [row] = await sql`select text from note where user_id = 'u1'`;
    expect(row?.text).toBe("hello");
  });

  it("reset leaves only the seed", async () => {
    await reset(sql, schema);
    expect((await sql`select count(*)::int as n from note`)[0]?.n).toBe(0);
  });

  it("setup seeds an empty database once, and a second run keeps the data", async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    expect(await setup(sql, schema)).toBe("seeded");
    await sql`update app_user set name = 'changed during the demo' where id = 'u1'`;
    expect(await setup(sql, schema)).toBe("kept");
    expect((await sql`select name from app_user where id = 'u1'`)[0]?.name).toBe("changed during the demo");
  });
});
