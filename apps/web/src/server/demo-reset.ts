// The demo reset (companion.md section 8): deletes every row the app wrote (source = 'app'), the private store
// included, and puts the clock back at DEMO_NOW. The seeded history (source = 'history') stays. Only the reset route
// imports this, since it reaches the private store.
import type { Sql } from "@base/db";
import { saveClock } from "./clock.ts";
import { clearPrivate } from "./move-together-private.ts";
import { saveStreaks } from "./move-together-streaks.ts";

export async function resetDemo(sql: Sql): Promise<void> {
  // No transaction: a reset that fails halfway is safe to run again.
  const tables = await sql<{ table_name: string }[]>`
    select table_name from information_schema.columns
    where table_schema = current_schema() and column_name = 'source' and table_name not like 'private\\_%'`;
  for (const { table_name } of tables) await sql`delete from ${sql(table_name)} where source = 'app'`;
  await clearPrivate(sql);
  await saveClock(sql, null);
  await saveStreaks(sql); // back to what the history alone gives
}
