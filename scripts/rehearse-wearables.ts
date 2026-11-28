// Run the real selection logic against invented measurements in a new local Postgres schema.
import { createInterface } from "node:readline";
import { once } from "node:events";
import { saveClock } from "../apps/web/src/server/clock.ts";
import { randomUUID } from "node:crypto";
import { connect } from "../db/client.ts";
import { setup } from "../db/run.ts";
import { scenarios, syntheticSnapshots, type Scenario } from "../packs/move-together/synthetic-wearables.ts";
import { companionMember, moments } from "../apps/web/src/server/move-together-companion.ts";
import { storeWearableContext } from "../apps/web/src/server/move-together-private.ts";
import { dueEvents } from "../apps/web/src/server/move-together-triggers.ts";

const [name, mode, ...extra] = process.argv.slice(2);
const interactive = mode === "--interactive";
if (!scenarios.includes(name as Scenario) || (mode && !interactive) || extra.length)
  throw new Error(`Choose one synthetic scenario: ${scenarios.join(", ")}`);
if (interactive && !process.stdin.isTTY) throw new Error("Interactive mode needs a terminal");
const member = "wearable-rehearsal";
const url = process.env.REHEARSAL_DATABASE_URL;
if (!url) throw new Error("Set REHEARSAL_DATABASE_URL to a local Postgres database for this rehearsal");
const schema = "mo_rehearsal_" + randomUUID().replaceAll("-", "");
const sql = connect(url, schema);
let created = false;
try {
  if (!sql.options.host.every(h => h.startsWith("/") || ["localhost", "127.0.0.1", "::1"].includes(h)))
    throw new Error("The rehearsal requires a local Postgres socket or loopback host");
  await sql`create schema ${sql(schema)}`;
  created = true;
  const [path] = await sql`select current_schema() as name`;
  if (path?.name !== schema) throw new Error("The connection must use the generated rehearsal schema");
  await setup(sql, schema);
  await sql`insert into app_user (id, name, role) values (${member}, 'Wearable rehearsal (synthetic)', 'member')`;
  await sql`insert into member (id, sharing, code) values (${member}, false, '742819')`;

  // Use the importer's source format inside the isolated schema. This is a synthetic ID, unrelated to the dataset.
  const source = "U" + "1".padStart(4, "0");
  const snapshots = syntheticSnapshots(name as Scenario);
  console.log(`Synthetic wearable rehearsal · ${name} · all readings are invented`);
  for (const snapshot of snapshots) {
    await sql.begin(tx => storeWearableContext(tx, source, snapshot.demo_day, snapshot.demo_data_through, snapshot.entry, member));
    const at = snapshot.demo_day + "T09:00:00";
    await dueEvents(sql, snapshot.demo_day + "T08:59:00", at);
    const card = moments(await companionMember(sql, member, at), at);
    console.log(`${at}  ${card?.text ?? "Quiet."}`);
  }
  if (interactive) {
    await saveClock(sql, snapshots.at(-1)!.demo_day + "T09:00:00");
    console.log(`In another terminal with the same REHEARSAL_DATABASE_URL, run:
DATABASE_URL="$REHEARSAL_DATABASE_URL" DB_SCHEMA=${schema} MODEL_PROVIDER=stub npm run dev -w @base/web -- --port 3001`);
    console.log("In the phone’s Settings, use http://<computer-LAN-IP>:3001, choose Wearable rehearsal (synthetic), then open Companion.");
    console.log("Stop the rehearsal web server, then press Enter here to remove its schema.");
    const terminal = createInterface({ input: process.stdin, output: process.stdout });
    const closed = once(terminal, "close");
    terminal.once("line", () => terminal.close());
    terminal.once("SIGINT", () => terminal.close());
    await closed;
  }
} finally {
  try {
    if (created) await sql`drop schema ${sql(schema)} cascade`;
  } finally {
    await sql.end();
  }
}
