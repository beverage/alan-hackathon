// Exercise the member chat service with a real provider and a fresh fictional profile.
// REHEARSAL_DATABASE_URL and the usual Claude gateway settings must be provided.
import { it } from "vitest";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { setNow, type ModelRequest } from "@base/core";
import { connect } from "../../../db/client.ts";
import { setup } from "../../../db/run.ts";
import { provider } from "../src/server/model.ts";
import { remember } from "../src/server/move-together-private.ts";
import { answerSpeech } from "../src/server/move-together-speech.ts";

it.skipIf(process.env.MO_LIVE_EVAL !== "1")("evaluates real Claude with a fictional member", async () => {
  const url = process.env.REHEARSAL_DATABASE_URL;
  if (!url) throw new Error("Set REHEARSAL_DATABASE_URL to a local Postgres database.");
  const claude = provider();
  assert.match(claude.name, /^(?:gateway|anthropic|bedrock):.*claude/i);
  const schema = "mo_chat_eval_" + randomUUID().replaceAll("-", "");
  const sql = connect(url, schema);
  let created = false;
  const failures: string[] = [];
  const scenarios = [
    { ask: "Tell me about the booking I have.", expect: /12:30/ },
    { ask: "How am I doing on my weekly activity goal?", expect: /target|check.in|weekly goal/i },
    { ask: "I wanted to book for swimming.", expect: /Book Swimming on [0-9-]+ at [0-9:]+/i },
    { ask: "Which activities have I checked in to this week?", expect: /Pilates/i },
    { ask: "Which Pilates session is Léa going to on Friday?", expect: /17:00.*Pilates.*Léa/s },
    { ask: "When is my next session?", expect: /12:30/ },
    { ask: "My mornings are hectic and I'd love to feel less scattered. Any ideas?", expect: /morning|night before|tonight|routine|scattered/i },
    { ask: "Would a short walk with a neighbour be a good way to ease into my week?", expect: /walk|stroll/i },
    { ask: "Suggest something based on my preferences", expect: /pilates/i },
    { ask: "Book pilots on Friday at five", expect: /pilates/i },
  ];
  try {
    assert(sql.options.host.every(host => host.startsWith("/") || ["localhost", "127.0.0.1", "::1"].includes(host)), "Use a local database");
    await sql`create schema ${sql(schema)}`;
    created = true;
    await setup(sql, schema);
    setNow("2026-12-02T12:25:00");
    await sql`delete from booking where member_id = 'sophie'`;
    await sql`insert into booking (id, member_id, session_id, created_at)
      values ('mo-eval-booking', 'sophie', 'c08-s2@2026-12-02', '2026-12-01T09:00:00')`;
    await sql`insert into check_in (id, member_id, session_id, at, method)
      values ('mo-eval-checkin', 'sophie', 'c08-s2@2026-12-02', '2026-12-02T12:23:00', 'code')`;
    await remember(sql, "sophie", { kind: "loved_it", activity: "pilates" }, "2026-12-02T12:24:00", "mo-eval-preference");
    const introduction = await answerSpeech(sql, "sophie", "Who are you?", provider);
    assert.match(introduction?.message ?? "", /\bMo\b/i);
    let swimmingCommand: string | undefined;
    for (const scenario of scenarios) {
      const calls: string[] = [];
      const member = await answerSpeech(sql, "sophie", scenario.ask, () => ({
        name: claude.name,
        async generate(req: ModelRequest) {
          const value = await claude.generate(req);
          calls.push(req.task);
          return value;
        },
      }));
      assert(member);
      console.log(JSON.stringify({ question: scenario.ask, provider: claude.name, calls, reply: member.message, actions: member.actions.length }));
      try {
        if (!scenario.ask.startsWith("Book ")) assert(calls.includes("mo.chat.plan"), "Expected a successful Claude tool-selection call");
        assert(calls.includes("mo.chat.compose"), "Expected a successful Claude reply-composition call");
        assert.match(member.message, scenario.expect);
        assert.doesNotMatch(member.message, /\b(?:i am mo|i['’]m mo|my name is mo|mo here|your alan companion|i can help you (?:book|find|with (?:activities|bookings)))\b/i);
        if (scenario.ask.includes("for swimming")) swimmingCommand = member.message.match(/Book Swimming on [0-9-]+ at [0-9:]+ at "[^"]+"/i)?.[0];
        if (scenario.ask === "When is my next session?") assert.doesNotMatch(member.message, /Swimming|18:30|14:30|17:00/);
        if (scenario.ask === "Suggest something based on my preferences") {
          assert.doesNotMatch(member.message, /Swimming|18:30/);
          assert.match(member.message, /try|start|could|how about|consider|short|gentle|mat|class|move/i);
        }
        assert.equal(member.actions.length, 0);
      } catch (error) {
        failures.push(scenario.ask + " — " + String(error));
      }
    }
    const [bookings] = await sql`select count(*)::integer as n from booking where member_id = 'sophie'`;
    assert.equal(bookings?.n, 1);
    assert.deepEqual(failures, []);
    assert(swimmingCommand, "Expected a confirmable swimming option");
    const confirmed = await answerSpeech(sql, "sophie", swimmingCommand, provider);
    assert(confirmed?.actions.some(line => line.action === "book" && line.outcome === "done"), confirmed?.message);
    const lookup = await answerSpeech(sql, "sophie", "Tell me about the booking I have.", provider);
    assert.match(lookup?.message ?? "", /Swimming/i);
    assert.match(lookup?.message ?? "", /Pilates/i);
    const earlier = "I call my Friday break the lantern hour.";
    await answerSpeech(sql, "sophie", earlier, provider);
    const remembered = await answerSpeech(sql, "sophie", "What did I call my Friday break?", provider);
    assert.match(remembered?.message ?? "", /lantern hour/i);
    const priced = await answerSpeech(sql, "sophie", "What is the total listed price of my bookings and how am I doing on my weekly goal?", provider);
    assert.match(priced?.message ?? "", /Total listed price.*€/i);
    assert.match(priced?.message ?? "", /target|check-in|weekly goal/i);
    assert.deepEqual(priced?.actions, []);
    console.log("Confirmed the offered swimming session and read it back alongside the original Pilates booking.");
  } finally {
    setNow(null);
    try {
      if (created) await sql`drop schema ${sql(schema)} cascade`;
    } finally {
      await sql.end();
    }
  }
}, 120_000);

it.skipIf(process.env.MO_LIVE_EVAL !== "1")("summarizes a correction and recalls the member’s exact words through Claude", async () => {
  const { runMoChat } = await import("../src/server/mo-chat.ts");
  const history = Array.from({length: 32}, (_, i) => ({question: "Hello again " + i, reply: "Welcome back."}));
  history[1] = {question: "I call my Friday break my lantern hour.", reply: "That's a lovely name."};
  history[17] = {question: "New name for my Friday break: copper comet. Please use that from now on.", reply: "Got it."};
  let summary = "";
  const reply = await runMoChat(provider(), {history, message: "What did I rename my end-of-week pause?"},
    async () => null, {get: () => null, async save(_, checkpoint) { summary = checkpoint.summary; }});
  assert.match(summary, /copper comet/i);
  assert.match(reply ?? "", /copper comet/i);
}, 90_000);
