import { readFile } from "node:fs/promises";
import { z } from "zod";
import { storeWearableContext } from "../../apps/web/src/server/move-together-private.ts";
import { connect } from "../../db/client.ts";
import { WearableEntry } from "../../packages/shared/src/wearable-context.ts";

const [snapshotPath] = process.argv.slice(2);
if (!snapshotPath || process.argv.length !== 3) throw new Error("Expected a prepared snapshot path");
const read = async (path: string) => JSON.parse(await readFile(path, "utf8"));
const snapshot = z.object({
  demo_day: z.iso.date(), demo_data_through: z.iso.date(), members: z.record(z.string(), z.string().min(1)).optional(), users: z.record(z.string(), z.unknown()),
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
      await storeWearableContext(tx, source, snapshot.demo_day, snapshot.demo_data_through, parsed.data, snapshot.members?.[source]);
    }
  });
  console.log(`Imported ${entries.length} member contexts for ${snapshot.demo_day}`);
} finally {
  await sql.end();
}
