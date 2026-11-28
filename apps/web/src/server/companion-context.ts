import type { Sql } from "@base/db";
import { extract, type Provider } from "@base/core";
import { z } from "zod";
import { SlowWeek, WearableMetrics, WearableTopic } from "../../../../packages/shared/src/wearable-context.ts";

// The calling server supplies the member identity and its clock. Neither comes from model output.
export async function readCompanionContext(sql: Sql, memberKey: string, asOf: string, topic: z.infer<typeof WearableTopic>) {
  const day = z.iso.date().parse(asOf);
  const [row] = await sql`select demo_day::text, data_through::text, metrics, slow_week from companion_wearable_context join wearable_source using (source_id)
    where member_id = ${memberKey} and demo_day <= ${day} order by demo_day desc limit 1`;
  if (!row) return { status: "unavailable" as const };
  const evidence = topic === "slow_week" ? SlowWeek.parse(row.slow_week) : WearableMetrics.parse(row.metrics)[topic];
  return { status: "available" as const, topic, snapshotDay: row.demo_day as string,
    dataThrough: row.data_through as string, evidence };
}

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
