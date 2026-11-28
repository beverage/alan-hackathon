// The one database connection. Plain Postgres through DATABASE_URL (pooled) and DB_SCHEMA, so the same code runs
// against Supabase, a Postgres on AWS, or a local one. No Supabase client anywhere.
import postgres from "postgres";

export type Sql = postgres.Sql;
export type QuerySql = postgres.ISql;

let shared: Sql | null = null;

export function schemaName(): string {
  const s = process.env.DB_SCHEMA || "app";
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error(`DB_SCHEMA must be a plain lowercase name, got "${s}"`);
  return s;
}

export function connect(url = process.env.DATABASE_URL, schema = schemaName()): Sql {
  if (!url) throw new Error("DATABASE_URL is not set (see .env.example)");
  return postgres(url, {
    prepare: false, // required by transaction poolers such as Supabase's port 6543
    max: 5,
    idle_timeout: 20,
    connection: { search_path: schema },
    onnotice: () => {},
  });
}

/** The process-wide pool, opened on first use. */
export function db(): Sql {
  shared ??= connect();
  return shared;
}

export function isConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}
