import type { Sql } from "@base/db";
import { extract, type Provider } from "@base/core";
import { z } from "zod";
import { WearableTopic } from "../../../../packages/shared/src/wearable-context.ts";

import { readCompanionContext } from "./move-together-private.ts";
export { readCompanionContext };

// Only the user's question goes to the intent model. Wearable values stay in the server-side tool result.
export async function lookupForQuestion(sql: Sql, model: Provider, memberKey: string, asOf: string, question: string) {
  const patterns = {
    steps: /\bsteps?\b/i,
    sleep_minutes: /\bsleep\b/i,
    resting_hr_bpm: /\b(resting heart rate|resting pulse)\b/i,
    slow_week: /\b(slow|slower|quiet|quieter) week\b/i,
  };
  const matches = WearableTopic.options.filter(topic => patterns[topic].test(question));
  const fallback = { topic: matches.length === 1 ? matches[0]! : null };
  const intent = await extract(model, {
    task: "companion.wearableTopic",
    instructions: "Choose the single wearable topic requested. Use null for unrelated or ambiguous questions.",
    schema: z.object({ topic: WearableTopic.nullable() }),
    input: question, fallback,
  });
  if (!intent.value.topic) return { status: "clarify" as const, topics: WearableTopic.options };
  return readCompanionContext(sql, memberKey, asOf, intent.value.topic);
}
