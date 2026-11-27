// node db/cli.ts migrate | seed | reset   (reads DATABASE_URL and DB_SCHEMA, loads .env if present)
import { existsSync } from "node:fs";
import { connect, schemaName } from "./client.ts";
import { migrate, reset, seed } from "./run.ts";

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
  } else if (cmd === "reset") {
    await reset(sql, schema);
    console.log(`reset schema "${schema}": dropped, migrated, seeded`);
  } else {
    console.error("usage: node db/cli.ts migrate | seed | reset");
    process.exitCode = 2;
  }
  if (!process.exitCode) console.log(`done in ${Date.now() - started} ms`);
} finally {
  await sql.end();
}
