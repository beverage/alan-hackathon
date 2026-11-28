import { readFile } from "node:fs/promises";
import { z } from "zod";
import { connect } from "../../db/client.ts";
import { WearableEntry } from "../../packages/shared/src/wearable-context.ts";

const [snapshotPath] = process.argv.slice(2);
if (!snapshotPath || process.argv.length !== 3) throw new Error("Expected a prepared snapshot path");
const read = async (path: string) => JSON.parse(await readFile(path, "utf8"));
const snapshot = z.object({
  demo_day: z.iso.date(), demo_data_through: z.iso.date(), users: z.record(z.string(), z.unknown()),
}).parse(await read(snapshotPath));
const entries = Object.entries(snapshot.users);
if (!entries.length) throw new Error("Snapshot contains no sources");
if (entries.some(([source]) => source.length !== 5 || !/^U[0-9]{4}$/.test(source)))
  throw new Error("Expected Thryve source IDs with an uppercase U and four ASCII digits");
const sql = connect();
try {
  await sql.begin(async tx => {
    for (const [source, entry] of entries) {
      const parsed = WearableEntry.safeParse(entry);
      if (!parsed.success) throw new Error("Missing or malformed mapped wearable snapshot");
      const { metrics, slow_week, age_band, device } = parsed.data;
      await tx`insert into wearable_source (source_id) values (${source}) on conflict do nothing`;
      await tx`insert into companion_wearable_context (source_id, demo_day, data_through, metrics, slow_week, age_band, device)
        values (${source}, ${snapshot.demo_day}, ${snapshot.demo_data_through}, ${tx.json(metrics)}, ${tx.json(slow_week)}, ${age_band}, ${device})
        on conflict (source_id, demo_day) do update set data_through = excluded.data_through,
        metrics = excluded.metrics, slow_week = excluded.slow_week, age_band = excluded.age_band, device = excluded.device`;
    }
  });
  console.log(`Imported ${entries.length} member contexts for ${snapshot.demo_day}`);
} finally {
  await sql.end();
}
