import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { afterAll, describe, expect, it } from "vitest";
import { connect } from "@base/db";
import { seedMomentFixtures } from "../../../packs/move-together/seed.ts";

const run = promisify(execFile);
const url = process.env.TEST_DATABASE_URL;
const schema = `t_companion_upgrade_${process.pid}`;
const cwd = fileURLToPath(new URL("../../..", import.meta.url));

describe.skipIf(!url)("startup upgrades existing demo history", () => {
  const sql = url ? connect(url, schema) : undefined!;
  const setup = () => run(process.execPath, ["db/cli.ts", "setup"], {
    cwd, env: { ...process.env, DATABASE_URL: url, DB_SCHEMA: schema },
  });
  afterAll(async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
  });

  it("runs through plain Node on an empty database and restores only missing history on restarts", async () => {
    expect((await setup()).stdout).toContain("empty, seeded");
    // Reproduce a database seeded before these historical acceptances and before the clock generated cards.
    await sql`delete from private_answer where id like 'accepted/%' and source = 'history'`;
    await sql`delete from private_moment where id like 'accepted/%' and source = 'history'`;
    await seedMomentFixtures(sql, true);
    await sql`insert into private_answer (id, member_id, moment_id, at, kind, choice, level)
      values ('keep-answer', 'sophie', 'mo-sophie-2', '2026-12-02T13:47:00', 'afterwards', 'fine', 'carry_on')`;
    await sql`update plan set weekly_dose = 6 where id = 'plan-sophie'`;

    for (let i = 0; i < 2; i++) {
      expect((await setup()).stdout).toContain("existing data kept");
      expect(await sql`select id from private_answer where id like 'accepted/%' and source = 'history'`).toHaveLength(2);
      expect(await sql`select id from private_moment where id like 'accepted/%' and source = 'history'`).toHaveLength(2);
      expect(await sql`select status from private_moment where id in ('mo-sophie-2','mo-sophie-3') order by id`)
        .toMatchObject([{ status: "open" }, { status: "expired" }]);
      expect(await sql`select choice from private_answer where id = 'keep-answer'`).toMatchObject([{ choice: "fine" }]);
      expect(await sql`select weekly_dose from plan where id = 'plan-sophie'`).toMatchObject([{ weekly_dose: 6 }]);
    }
  });
});
