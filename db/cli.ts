// node db/cli.ts migrate | seed | reset | setup   (reads DATABASE_URL and DB_SCHEMA, loads .env if present)
// setup is what the container runs at start: migrate, then seed only if the database is empty.
import { existsSync } from "node:fs";
import { connect, schemaName } from "./client.ts";
import { migrate, reset, seed, setup } from "./run.ts";

if (existsSync(".env")) process.loadEnvFile(".env");

const cmd = process.argv[2];
const schema = schemaName();
const sql = connect(process.env.DATABASE_URL, schema);
const started = Date.now();
try {
  if (cmd === "migrate") console.log(`applied ${(await migrate(sql, schema)).join(", ")} in schema "${schema}"`);
  else if (cmd === "seed") {
    await seed(sql);
    console.log(`seeded schema "${schema}"`);
  } else if (cmd === "setup") {
    const done = await setup(sql, schema);
    console.log(`schema "${schema}" ready: ${done === "seeded" ? "empty, seeded" : "existing data kept"}`);
  } else if (cmd === "reset") {
    await reset(sql, schema);
    console.log(`reset schema "${schema}": dropped, migrated, seeded`);
  } else {
    console.error("usage: node db/cli.ts migrate | seed | reset | setup");
    process.exitCode = 2;
  }
  if (!process.exitCode) console.log(`done in ${Date.now() - started} ms`);
} finally {
  await sql.end();
}
