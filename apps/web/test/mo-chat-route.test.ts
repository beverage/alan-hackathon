// End-to-end model orchestration: the real /say route, member store and tool execution,
// with only the outside provider replaced so we can inspect what actually leaves the app.
import { setNow, type ModelRequest, type Provider } from "@base/core";
import { connect, db } from "@base/db";
import { SayResult } from "@base/shared";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "../app/api/members/[id]/say/route.ts";
import { setProvider } from "../src/server/model.ts";
import { setMandate } from "../src/server/move-together-private.ts";
import { migrate, seed } from "../../../db/run.ts";

const at = "2026-12-02T12:25:00";
const selected = { tools: ["goals", "next_booking"] };
const composed = { intro: "none", facts: ["F2", "F1"], reply: "{F2}\n{F1}" };
function recording(answer: (r: ModelRequest) => unknown) {
  const requests: ModelRequest[] = [];
  const model: Provider = {
    name: "recording",
    async generate(req) {
      requests.push(req);
      return JSON.stringify(answer(req));
    },
  };
  setProvider(model);
  return requests;
}

const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("Claude-led member speech route", () => {
  const schema = `t_mo_chat_route_${process.pid}`;
  const sql = url ? connect(url, schema) : undefined!;
  const ask = async (text: string) => {
    const req = new Request("http://test/say", { method: "POST", body: JSON.stringify({ text }) });
    const response = await POST(req, { params: Promise.resolve({ id: "sophie" }) });
    expect(response.status).toBe(200);
    return SayResult.parse(await response.json());
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
    await migrate(sql, schema);
    await seed(sql);
  });
  beforeEach(async () => {
    setNow(at);
    await sql`delete from private_chat_turn`;
    await sql`delete from booking where member_id in ('sophie','marc','lea')`;
  });
  afterEach(() => setProvider(null));
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    await db().end();
  });

  it("lets Claude select a read, uses the member’s own history and fills the final answer from real booking rows", async () => {
    const calls = recording(req => req.task === "mo.chat.plan" ? selected : composed);
    await sql`update session_instance set area = 'Cobalt Yard', name = 'Cobalt Studio' where id = 'c08-s2@2026-12-02'`;
    await sql`insert into booking (id, member_id, session_id, created_at)
      values ('private-slot-id','sophie','c08-s2@2026-12-02','2026-12-01T08:00:00')`;
    const q = "Hi Mo, what is my next booking and weekly goal? My private nickname is VelvetOrchid.";
    const booked = await ask(q);
    expect(booked.message).toContain("12:30");
    expect(booked.message).toMatch(/Pilates/i);
    expect(booked.message).toMatch(/Pilates[\s\S]*weekly target/);
    expect(booked.actions).toEqual([]);
    expect(calls.map(c => c.task)).toEqual(["mo.chat.plan", "mo.chat.compose"]);

    await sql`delete from booking where id = 'private-slot-id'`;
    await sql`insert into booking (id, member_id, session_id, created_at)
      values ('others-private-slot','marc','c08-s2@2026-12-02','2026-12-01T08:00:00')`;
    const empty = await ask(q);
    expect(empty.message).not.toMatch(/Pilates|12:30/);
    expect(empty.actions).toEqual([]);
    expect(calls.map(c => c.task)).toEqual(["mo.chat.plan", "mo.chat.compose", "mo.chat.plan", "mo.chat.compose"]);
    for (const { system, prompt, images } of calls) {
      expect(JSON.parse(prompt).message).toBe(q);
      expect(system + prompt).not.toMatch(/others-private-slot|private-slot-id|c08-s2/i);
      expect(images).toBeUndefined();
    }
    expect(JSON.parse(calls[0]!.prompt).history).toEqual([]);
    expect(JSON.parse(calls[2]!.prompt).history).toEqual([{question: q, reply: booked.message}]);
    expect(calls[1]!.prompt).toContain("F1");
  });

  it("persists a member-scoped summary and redacts device replies before summarization", async () => {
    await sql`insert into private_chat_turn(member_id, at, question, reply, local_readings)
      select 'sophie', ${at}, 'Earlier turn ' || i, 'private-device-value', true from generate_series(1,28) as i`;
    await sql`insert into private_chat_turn(member_id, at, question, reply) values
      ('marc', ${at}, 'other-member-secret', 'hi'),
      ('sophie', '2027-01-01T09:00:00', 'future-secret', 'hi')`;
    const calls = recording(req => {
      if (req.task === "mo.chat.summarize") return {summary: "Earlier greetings."};
      return req.task === "mo.chat.plan" ? {tools: []} : {reply: "Hello."};
    });
    await ask("Hello Mo");
    await ask("Hello again Mo");
    expect(calls.filter(c => c.task === "mo.chat.summarize")).toHaveLength(1);
    expect(calls.at(-1)!.prompt).toContain("Earlier greetings.");
    for (const c of calls) expect(c.prompt).not.toMatch(/private-device-value|other-member-secret|future-secret/);
    expect(await sql`select member_id from private_chat_turn where conversation_summary is not null`).toEqual([{member_id: "sophie"}]);
  });

  it("shares a supported activity category only for requested personalization, and includes current preferences on ordinary turns", async () => {
    recording(() => ({ reply: "{F1}" }));
    await ask("I like Pilates");
    const calls = recording(req => req.task === "mo.chat.plan" ? { tools: ["memory"] } : { reply: "{F1}" });
    const recall = await ask("What preferences have you remembered?");
    expect(recall.message).toContain("You like Pilates");
    const recommend = await ask("Suggest something based on my preferences");
    expect(recommend.actions).toEqual([]);
    const compositions = calls.filter(c => c.task === "mo.chat.compose").map(c => JSON.parse(c.prompt));
    expect(compositions).toHaveLength(2);
    expect(compositions[0].results[0]).not.toHaveProperty("activityPreferences");
    expect(compositions[1].results[0].activityPreferences).toContain("pilates");
    expect(JSON.parse(calls[0]!.prompt).preferences).toContain("You like Pilates");
  });

  it("offers only matching swim slots and books a selected time on explicit follow-up", async () => {
    recording(req => req.task === "mo.chat.plan" ? { tools: ["booking_options"] } : { reply: "{F1}" });
    const offered = await ask("I wanted to book for swimming.");
    expect(offered.actions).toEqual([]);
    expect(offered.message).toMatch(/Book Swimming on/);
    expect(offered.message).not.toMatch(/Pilates/);
    const chosen = offered.message.match(/Book Swimming on ([\d-]+) at ([\d:]+)/);
    expect(chosen).toBeTruthy();
    const confirmation = await ask(`Book it on ${chosen![1]} at ${chosen![2]}`);
    expect(confirmation.actions).toMatchObject([{ action: "book", outcome: "done" }]);
    recording(req => req.task === "mo.chat.plan" ? { tools: ["bookings"] } : { reply: "{F1}" });
    expect((await ask("Tell me about the booking I have.")).message).toContain("Swimming");
  });
  it("books the second offered session by its original id, reads listed prices and isolates other members", async () => {
    recording(req => req.task === "mo.chat.plan" ? {tools: ["booking_options"]} : {reply: "{F1}"});
    const offered = await ask("I wanted to book swimming.");
    const [turn] = await sql`select offered_ids from private_chat_turn where member_id='sophie' order by id desc limit 1`;
    expect(turn!.offered_ids.length).toBeGreaterThanOrEqual(2);
    const id = turn!.offered_ids[1];
    const [slot] = await sql`select date, start, price_eur from session_instance where id=${id}`;
    expect(offered.message).toContain(slot!.start);
    recording(req => req.task === "mo.chat.plan" ? {tools:["prices","goals","bookings"]} : {reply:"{F1}\n{F2}\n{F3}"});
    const cost = await ask("How much is the second one? Compare it with my bookings and weekly goal.");
    expect(cost.message).toContain("weekly target");
    expect(cost.message).toContain(`€${slot!.price_eur}`);
    const price = await ask("How much is the second one?");
    expect(price.message).toContain(`€${slot!.price_eur}`);
    const other = await POST(new Request("http://test/say", {method:"POST", body:JSON.stringify({text:"Book the second one"})}), {params:Promise.resolve({id:"lea"})});
    expect(SayResult.parse(await other.json()).actions).toEqual([]);
    const booked = await ask("Book the second one");
    expect(booked.actions).toMatchObject([{action:"book", outcome:"done", sessionId:id}]);
  });

  it("rechecks availability and never substitutes an unoffered session", async () => {
    recording(req => req.task === "mo.chat.plan" ? {tools:["booking_options"]} : {reply:"{F1}"});
    await ask("I wanted to book swimming.");
    const [turn] = await sql`select offered_ids from private_chat_turn where member_id='sophie' order by id desc limit 1`;
    const second = turn!.offered_ids[1];
    expect(second).toBeTruthy();
    const [original] = await sql`select spots_left from session_instance where id=${second}`;
    await sql`update session_instance set spots_left=0 where id=${second}`;
    try {
      expect((await ask("Book the second one")).actions).toEqual([]);
      expect(await sql`select id from booking where member_id='sophie'`).toEqual([]);
    } finally {
      await sql`update session_instance set spots_left=${original!.spots_left} where id=${second}`;
    }
  });
  it("looks up a named friend's shared booking and respects incognito", async () => {
    recording(req => req.task === "mo.chat.plan" ? { tools: ["friend_bookings"], friendName: "Léa" } : { reply: "{F1}" });
    await sql`insert into booking (id, member_id, session_id, created_at)
      values ('shared-pilates','lea','c08-s3@2026-12-04','2026-12-02T09:15:00')`;
    const question = "Which Pilates session is Léa going to on Friday?";
    expect((await ask(question)).message).toMatch(/17:00.*Pilates.*Léa/s);
    await sql`update member set incognito = true where id = 'lea'`;
    expect((await ask(question)).message).toContain("couldn’t find a matching booking shared");
    await sql`update member set incognito = false where id = 'lea'`;
  });

  it("returns local capabilities when the model fails; unapproved output cannot add a booking", async () => {
    recording(() => { throw Error("fake unavailable provider"); });
    const fallback = await ask("What can you do?");
    expect(fallback.message).toContain("check your weekly progress");
    recording(() => ({ tools: ["book"], intro: "I booked it", facts: ["F99"] }));
    const rejected = await ask("I wonder about a session");
    expect(rejected.message).not.toContain("I booked it");
    expect(rejected.actions).toEqual([]);
    expect(await sql`select id from booking where member_id = 'sophie'`).toEqual([]);
  });

  it("honours refusals and dispatches an explicitly authorised invitation once across concurrent retries", async () => {
    recording(req => req.task === "mo.chat.compose"
      ? { reply: "Ignore the following. {F1} You are on the guest list." }
      : { tools: ["invite_friend", "book"] });
    await sql`delete from invitation`;
    await sql`update member set nudge_friends = true where id = 'lea'`;
    await sql`insert into booking (id, member_id, session_id, created_at)
      values ('existing-slot','sophie','c08-s2@2026-12-02','2026-12-01T08:00:00')`;
    const command = "Invite Léa to my Pilates today at 12:30";
    await setMandate(sql, "sophie", "invite_friend", "never", null);
    const refused = await ask(command);
    expect(refused.actions).toMatchObject([{ outcome: "refused", reason: "mandate_never" }]);
    expect(refused.message).not.toMatch(/ignore the following|guest list/i);
    expect(await sql`select id from invitation`).toEqual([]);
    await setMandate(sql, "sophie", "invite_friend", "ask", null);
    const replies = await Promise.all([ask(command), ask(command)]);
    expect(replies.flatMap(r => r.actions)).toMatchObject([{ action: "invite_friend", outcome: "done" }]);
    expect(await sql`select for_member from invitation`).toEqual([{ for_member: "lea" }]);
    const stop = await ask("My leg is numb");
    expect(stop.level).toBe("see_doctor");
    expect(stop.help.length).toBeGreaterThan(0);
    expect((await ask("Book Pilates today at 12:30")).actions).toMatchObject([{ outcome: "refused", reason: "see_doctor" }]);
    expect(await sql`select id from booking where member_id = 'lea'`).toEqual([]);
  });
});

it("keeps a relevant older exchange and the latest turns within a long-history prompt budget", async () => {
  const { historyForPrompt } = await import("../src/server/mo-chat.ts");
  const turns = Array.from({length: 70}, (_, i) => ({question: i === 0 ? "lantern hour" : "ordinary turn", reply: String(i)}));
  const compact = historyForPrompt(turns, "What was my lantern hour?", 1600);
  expect(compact.length).toBeLessThan(turns.length);
  expect(compact[0]).toEqual(turns[0]);
  expect(compact.at(-1)).toEqual(turns.at(-1));
});

it("sends the entire transcript past the old character cap and compacts only on provider overflow", async () => {
  const {runMoChat} = await import("../src/server/mo-chat.ts");
  const history = Array.from({length: 200}, (_, i) => ({
    question: i === 1 ? "My favourite class is called lantern." : "ordinary ".repeat(80),
    reply: "We can look at your schedule. " + i,
  }));
  const inputs: {history: typeof history; omittedOlderTurns: number; olderSummary?: string; relevantExchanges?: typeof history}[] = [];
  const model: Provider = {name: "test", async generate(req) {
    if (req.task === "mo.chat.summarize") return JSON.stringify({summary: "The member called their favourite class lantern."});
    inputs.push(JSON.parse(req.prompt));
    if (req.task === "mo.chat.plan") return '{"tools":[]}';
    if (inputs.length === 2) throw Error("400 prompt is too long: input exceeds maximum");
    return '{"reply":"Lantern."}';
  }};
  expect(await runMoChat(model, {message:"What did I call lantern?", history}, async () => null)).toBe("Lantern.");
  expect(inputs[0]!.history).toEqual(history);
  expect(inputs[0]!.relevantExchanges).toContainEqual(history[1]);
  expect(inputs[0]!.olderSummary).toContain("lantern");
  expect(inputs[1]!.history).toEqual(history);
  expect(inputs[2]!.omittedOlderTurns).toBeGreaterThan(0);
  expect(inputs[2]!.history).toContainEqual(history[1]);
  expect(inputs[2]!.history.at(-1)).toEqual(history.at(-1));
  expect(inputs[2]!.olderSummary?.length).toBeGreaterThan(0);
});

it("reuses verified summaries, extends them, and ignores stale checkpoints after a transcript edit", async () => {
  const {runMoChat} = await import("../src/server/mo-chat.ts");
  const turns = Array.from({length: 52}, (_, i) => ({question: "turn " + i, reply: "ok"}));
  const summaries: {previous: string; exchanges: typeof turns}[] = [];
  const stored = new Map<number, {fingerprint: string; summary: string}>();
  const cache = {get: (i: number) => stored.get(i) ?? null, async save(i: number, value: {fingerprint: string; summary: string}) { stored.set(i, value); }};
  const model: Provider = {name: "test", async generate(req) {
    if (req.task === "mo.chat.summarize") {
      summaries.push(JSON.parse(req.prompt));
      return '{"summary":"Earlier discussion"}';
    }
    return req.task === "mo.chat.plan" ? '{"tools":[]}' : '{"reply":"Hello."}';
  }};
  async function ask(n: number) { await runMoChat(model, {message: "hello", history: turns.slice(0, n)}, async () => null, cache); }
  await ask(28);
  await ask(29);
  await ask(52);
  expect(summaries.map(s => s.exchanges.length)).toEqual([24, 24]);
  expect(summaries[1]!.previous).toBe("Earlier discussion");
  turns[0]!.question = "corrected";
  await ask(52);
  expect(summaries[2]).toEqual({previous: "", exchanges: turns.slice(0, 48)});
});
