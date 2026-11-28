// Schema, seed and reset, used by the CLI, the bootstrap command and the tests.
import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { dirname, join } from "node:path";
import { pack } from "../pack.config.ts";
import type { Sql } from "./client.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

export const demoUsers = [
  { id: "u1", name: "Demo member A", role: "member" },
  { id: "u2", name: "Demo member B", role: "member" },
  { id: "u3", name: "Demo member C", role: "member" },
  { id: "s1", name: "Demo staff", role: "staff" },
] as const;

export async function migrate(sql: Sql, schema: string): Promise<string[]> {
  const files = ["db/schema.sql", ...pack.schema];
  await sql.unsafe(`create schema if not exists "${schema}"`);
  for (const f of files) {
    const text = await readFile(join(root, f), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(`set local search_path to "${schema}"`);
      await tx.unsafe(text);
    });
  }
  return files;
}

type PackSeed = { seed(sql: Sql): Promise<void>; upgrade?(sql: Sql): Promise<void> };

async function packSeed(): Promise<PackSeed | null> {
  return pack.seed ? import(pathToFileURL(join(root, pack.seed)).href) : null;
}

export async function seed(sql: Sql): Promise<void> {
  for (const u of demoUsers) {
    await sql`insert into app_user ${sql(u)} on conflict (id) do update set name = excluded.name, role = excluded.role`;
  }
  await (await packSeed())?.seed(sql);
}

/**
 * What a deployed server runs at start: the tables every time, the demo data only into an empty database.
 * A fresh database (a new Qovery preview, whose database is cloned empty) gets seeded; a restart during the demo keeps its state.
 */
export async function setup(sql: Sql, schema: string): Promise<"seeded" | "kept"> {
  await migrate(sql, schema);
  const users = (await sql`select count(*)::int as n from app_user`)[0]?.n ?? 0;
  if (users > 0) {
    await (await packSeed())?.upgrade?.(sql);
    return "kept";
  }
  await seed(sql);
  return "seeded";
}

export async function reset(sql: Sql, schema: string): Promise<void> {
  await sql.unsafe(`drop schema if exists "${schema}" cascade`);
  await migrate(sql, schema);
  await seed(sql);
}
