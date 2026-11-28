// Private operator CLI for the companion tool. Pass a topic for offline use, or a question for model selection.
import { connect } from "../db/client.ts";
import { provider } from "../apps/web/src/server/model.ts";
import { lookupForQuestion, readCompanionContext } from "../apps/web/src/server/companion-context.ts";
import { WearableTopic } from "../packages/shared/src/wearable-context.ts";

const [memberKey, demoDay, query] = process.argv.slice(2);
if (!memberKey || !demoDay || !query) throw new Error("Expected a member alias, demo date and topic or question");
const sql = connect();
try {
  const topic = WearableTopic.safeParse(query);
  const result = topic.success
    ? await readCompanionContext(sql, memberKey, demoDay, topic.data)
    : await lookupForQuestion(sql, provider(), memberKey, demoDay, query);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await sql.end();
}
