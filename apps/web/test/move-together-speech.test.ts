import { setNow } from "@base/core";
import { connect, db } from "@base/db";
import { SayResult } from "@base/shared";
import { POST } from "../app/api/members/[id]/say/route.ts";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { migrate, seed } from "../../../db/run.ts";
import { walkingRequest, demoLabHistory } from "../src/server/walking-twin.ts";
import { answerSpeech, bookingCommand } from "../src/server/move-together-speech.ts";
import { listActions, recall, setMandate } from "../src/server/move-together-private.ts";

import { openInvitations } from "../src/server/move-together-invitations.ts";

const activities = [{ id: "pilates", label: "Pilates" }, { id: "yoga", label: "Yoga" }];
it.each(["what you can", "what you can do", "What can you do?", "Hey Mo, tell me what you can do for me.", "How can you help me?"])("explains capabilities for %s", async text => {
  const response = await answerSpeech(null, "sophie", text, () => { throw new Error("unexpected model call"); });
  expect(response?.message).toContain("check your weekly progress");
  expect(response?.actions).toEqual([]);
});

describe("booking consent", () => {
  it.each(["When is Pilates?", "I don't want Pilates", "Do I have Pilates?", "Book Pilates if Marc goes",
    "Book Pilates or yoga", "Book Pilates for Marc", "Book Pilates next year", "Book Pilates; actually don't",
    "Can I book Pilates?", "Don't book Pilates", "Could you explain how to book Pilates?"])("keeps %s read only", words => {
    expect(bookingCommand(words, activities)).toBeNull();
  });
  it("accepts an explicit booking command with supported constraints", () => {
    expect(bookingCommand("Can you book me yoga on Friday at 9:30?", activities)).toEqual({
      activity: activities[1], day: "friday", start: "09:30",
    });
  });
});
describe("walking scenario boundaries", () => {
  it("leaves everyday speech alone and asks for supported constraints", () => {
    expect(walkingRequest("book a walk")).toBeNull();
    expect(walkingRequest("what if i add two 20-minute walks on monday and monday?")).toHaveProperty("help");
    expect(walkingRequest("what if i add three 20-minute walks at 23:50?")).toHaveProperty("help");
    expect(walkingRequest("what if walking changes my hba1c?")?.help).toContain("cannot predict");
  });
  it("shows only the selected member’s demo labs available by the simulated date", () => {
    const early = demoLabHistory("sophie", "2026-10-06");
    expect(early).toContain("2026-10-05");
    expect(early).not.toContain("2026-11-16");
    expect(demoLabHistory("marc", "2026-12-01")).toContain("No demo lab");
  });
});
const url = process.env.TEST_DATABASE_URL;
describe.skipIf(!url)("member speech service", () => {
  const schema = `t_speech_${process.pid}`;
  const sql = url ? connect(url, schema) : undefined!;
  const at = "2026-12-02T12:25:00";
  const ask = async (text: string) => {
    const req = new Request("http://test/say", { method: "POST", body: JSON.stringify({ text }) });
    return SayResult.parse(await (await POST(req, { params: Promise.resolve({ id: "sophie" }) })).json());
  };
  beforeAll(async () => {
    process.env.DATABASE_URL = url;
    process.env.DB_SCHEMA = schema;
  });
  beforeEach(async () => {
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await migrate(sql, schema);
    await seed(sql);
    setNow(at);
    await sql`delete from booking where member_id = 'sophie'`;
  });
  afterAll(async () => {
    setNow(null);
    await sql.unsafe(`drop schema if exists "${schema}" cascade`);
    await sql.end();
    await db().end();
  });
  it("previews walking time and private clashes without booking, even on repeat", async () => {
    await sql`insert into private_busy (id, member_id, starts_at, ends_at, label)
      values ('twin-block', 'sophie', '2026-12-07T12:30:00', '2026-12-07T13:00:00', 'private label')`;
    for (let i = 0; i < 2; i++) {
      const response = await ask("What if I add three 20-minute walks next week?");
      expect(response.message).toMatch(/60 minutes.*monday 12:30 · calendar clash. 13:00/s);
      expect(response.message).not.toContain("private label");
      expect(response.actions).toEqual([]);
    }
    expect(await sql`select id from booking where member_id = 'sophie'`).toEqual([]);
    expect((await ask("What if I add two 15-minute walks on Tuesday and Friday at 09:15?")).message)
      .toMatch(/30 minutes.*tuesday 09:15.*friday 09:15/s);
    expect((await ask("What if I walk more?")).message).toContain("Try");
    expect((await ask("Show my demo lab history")).message).toContain("Fictional demo");
  });

  it("sends one private session invitation on an explicit request, respecting the recipient and the mandate", async () => {
    const request = "Invite Léa to my Pilates today at 12:30";
    await sql`delete from invitation`;
    await sql`delete from booking where member_id = 'lea'`;
    expect((await ask(request)).message).toContain("Which of your upcoming bookings");
    await sql`insert into booking (id, member_id, session_id, created_at)
      values ('invite-booked', 'sophie', 'c08-s2@2026-12-02', '2026-12-02T09:00:00')`;
    expect((await ask(request)).message).toContain("couldn’t send");
    await sql`update member set nudge_friends = true where id = 'lea'`;
    for (const text of ["Don't invite Léa to Pilates", request + " if Marc goes", "When should I invite Léa?"]) {
      expect((await ask(text)).actions).toEqual([]);
    }
    await setMandate(sql, "sophie", "invite_friend", "never", null);
    expect((await ask(request)).actions).toMatchObject([{ outcome: "refused", reason: "mandate_never" }]);
    expect(await sql`select id from invitation`).toEqual([]);
    await setMandate(sql, "sophie", "invite_friend", "ask", null);
    const replies = await Promise.all([ask(request), ask(request)]);
    expect(replies.flatMap(r => r.actions)).toMatchObject([{ action: "invite_friend", outcome: "done" }]);
    expect(await sql`select for_member from invitation`).toEqual([{ for_member: "lea" }]);
    expect(await openInvitations(sql, "lea")).toMatchObject([{ text: "Sophie is going to Pilates today at 12:30. Join if you're up for it" }]);
    expect(await sql`select id from booking where member_id = 'lea'`).toEqual([]);
    await sql`update member set nudge_friends = false where id = 'lea'`;
    expect(await openInvitations(sql, "lea")).toEqual([]);
  });

  it("keeps weekly attendance separate from bookings in the morning agenda", async () => {
    await sql`insert into booking (id, member_id, session_id, created_at) values
      ('agenda', 'sophie', 'c08-s2@2026-12-02', '2026-12-02T09:00:00')`;
    expect((await ask("Good morning")).message).toMatch(/weekly target is 3.*checked in to 0.*12:30.*Pilates/s);
    expect((await ask("What's my goal?")).actions).toEqual([]);
    await sql`update plan set status = 'draft' where member_id = 'sophie'`;
    expect((await ask("What's my goal?")).message).toContain("don’t have an approved");
  });
  it("uses the selected profile for identity and keeps a booking capability question read-only", async () => {
    for (const [id, name] of [["sophie", "Sophie"], ["marc", "Marc"]] as const) {
      const identity = await answerSpeech(sql, id, "Hey Mo, do you know who I am?", () => { throw new Error("unexpected model call"); });
      expect(identity?.message).toContain(name + "’s profile");
      expect(identity?.actions).toEqual([]);
    }
    const help = await ask("Can you book me a class?");
    expect(help.message).toContain("for you, Sophie");
    expect(help.actions).toEqual([]);
    expect(await listActions(sql, "sophie", at)).toEqual([]);
  });
  it("reports her own schedule and visible friend options, and only books an unambiguous request", async () => {
    expect((await ask("What have I booked this week?"))?.message).toContain("no matching upcoming booking");
    const question = await ask("When is Pilates on Friday?");
    expect(question?.message).toMatch(/17:00/);
    expect((await ask("I don't want Pilates"))?.actions).toEqual([]);
    const choose = await ask("Can you book me Pilates on Friday?");
    expect(choose?.message).toContain("Which session");
    expect(await listActions(sql, "sophie", at)).toEqual([]);
    const booked = await ask("Can you book me a Pilates class on Friday at 17:00?");
    expect(booked?.actions).toMatchObject([{ action: "book", outcome: "done", sessionId: "c08-s3@2026-12-04" }]);
    expect((await ask("Do I have Pilates Friday?"))?.message).toContain("17:00");
    await sql`update member set sharing = false where id = 'marc'`;
    expect((await ask("When could I go with Marc?"))?.message).toContain("couldn’t find");
  });
  it("moves an exact booking inside a full weekly dose, preserves it on failure, and undoes the move once", async () => {
    const { undo } = await import("../src/server/move-together-act.ts");
    await sql`insert into session_instance (id, activity, date, start, name, area, spots_left, price_eur, duration_min)
      values ('new-sat', 'pilates', '2026-12-05', '10:00', 'Garden Hall', 'North', 2, 0, 30)`;
    const { createBooking } = await import("../src/server/move-together-bookings.ts");
    const { feed } = await import("../src/server/move-together-feed.ts");
    const original = { sessionId: "c08-s3@2026-12-04" };
    await sql`delete from invitation`;
    await sql`delete from booking where member_id = 'lea'`;
    await createBooking(sql, { memberId: "sophie", sessionId: original.sessionId });
    const invitations = async () => (await feed(sql, "lea", at))!.items.filter(i => i.kind === "invitation");
    expect(await invitations()).toHaveLength(1);
    expect(await openInvitations(sql, "lea")).toMatchObject([{ sessionId: original.sessionId }]);
    await sql`update plan set weekly_dose = 1 where member_id = 'sophie'`;
    const request = "Move my Pilates from Friday at 17:00 to Saturday at 10:00";
    expect((await ask(request + " if it rains")).actions).toEqual([]);
    expect((await ask(request.replace("Saturday", "2026-02-31"))).actions).toEqual([]);
    expect((await ask(request + " with Marc")).actions).toEqual([]);
    await setMandate(sql, "sophie", "move_booking", "never", null);
    expect((await ask(request)).actions[0]?.reason).toBe("mandate_never");
    await setMandate(sql, "sophie", "move_booking", "ask", null);
    const move = (await ask(request)).actions[0]!;
    expect(move).toMatchObject({ action: "move_booking", outcome: "done", sessionId: "new-sat" });
    expect((await ask(request)).actions).toEqual([]);
    expect(await openInvitations(sql, "lea")).toEqual([]);
    expect(await invitations()).toEqual([]);
    await sql`update plan set status = 'draft' where member_id = 'sophie'`;
    expect(await undo(sql, "sophie", move.id)).toBe("too_late");
    expect(await sql`select session_id from booking where member_id='sophie' and source='app'`).toMatchObject([{ session_id: "new-sat" }]);
    await sql`update plan set status = 'approved' where member_id = 'sophie'`;
    expect(await undo(sql, "sophie", move.id)).toBe("done");
    expect(await invitations()).toHaveLength(1);
    expect(await openInvitations(sql, "lea")).toMatchObject([{ sessionId: original.sessionId }]);
    expect(await undo(sql, "sophie", move.id)).toBe("too_late");
    expect(await sql`select session_id from booking where member_id='sophie' and source='app'`).toMatchObject([{ session_id: original.sessionId }]);
    await sql`update session_instance set spots_left = 0 where id='new-sat'`;
    expect((await ask(request)).actions).toEqual([]);
    const next = await ask("Move my Pilates from Friday at 17:00 to the next available slot");
    expect(next.actions).toMatchObject([{ action: "move_booking", outcome: "done" }]);
    expect(next.actions[0]!.sessionId).not.toBe("new-sat");
  });

  it("grounds free conversation in the current message including member-entered names", async () => {
    await ask("I like Pilates");
    const prompts: string[] = [];
    const model = () => ({ name: "recording", generate: async (req: import("@base/core").ModelRequest) => {
      if (req.task === "mo.chat.plan") return JSON.stringify({ tools: [] });
      expect(req.task).toBe("mo.chat.compose");
      prompts.push(req.prompt);
      return JSON.stringify({ reply: "Would a short break fit between your meetings?" });
    } });
    for (const text of ["Hello, Mo!", "Marc and I have back-to-back meetings."]) {
      const reply = await answerSpeech(sql, "sophie", text, model);
      expect(reply).toMatchObject({ message: "Would a short break fit between your meetings?", actions: [] });
    }
    expect(JSON.parse(prompts[1]!).message).toBe("Marc and I have back-to-back meetings.");
    expect(JSON.parse(prompts[1]!).memberName).toBe("Sophie");
    expect(JSON.parse(prompts[1]!).preferences).toContain("You like Pilates");
    expect(prompts[0]).not.toEqual(prompts[1]);
    expect(await listActions(sql, "sophie", at)).toEqual([]);
  });

  it("answers conversational requests and read-only follow-ups using member data", async () => {
    // Structured requests stay local; greetings also work when the provider is unavailable.
    const turn = async (text: string, member = "sophie") => (await answerSpeech(sql, member, text, () => { throw new Error("Unexpected model access"); }))!;
    expect((await turn("Hello, Mo!")).message).toBe("Hi! What’s on your mind?");
    expect((await turn("Who are you?")).message).toContain("I’m Mo");
    expect((await turn("When is my next session?")).message).toContain("no matching upcoming booking");
    await sql`insert into booking (id, member_id, session_id, created_at) values
      ('future', 'sophie', 'c08-s2@2026-12-09', '2026-12-01T09:00:00'),
      ('closer', 'sophie', 'c08-s2@2026-12-02', '2026-12-01T09:00:00')`;
    const next = await turn("What's my next class?");
    expect(next.message).toMatch(/2026-12-02 at 12:30.*Pilates/);
    expect(next.message).not.toContain("2026-12-09");
    expect((await turn("What should I do if I feel lonely?")).message).toContain("hear from");
    expect((await turn("Another idea?", "lea")).message).toContain("What would you like");
    expect((await turn("Another idea?")).message).toContain("saying hello");
    expect((await turn("I’m feeling overwhelmed")).message).toContain("one minute");
    setNow("2026-12-02T13:00:00");
    expect((await turn("Tell me more")).message).toContain("What would you like");
    expect((await turn("Can you help me get some exercise today?")).message).toContain("weekly target");
    expect((await turn("Why did you suggest Pilates?")).message).toMatch(/Pilates.*space.*approved plan/s);
    expect((await turn("Why did you suggest it?")).message).toContain("Which activity");
    expect((await turn("Book pilots on Friday at five")).message).toMatch(/Did you mean Pilates on friday.*five AM or PM/i);
    const lookedUp = await turn("Friday");
    expect(lookedUp.message).toMatch(/2026-12-04.*Pilates/);
    expect(lookedUp.actions).toEqual([]);
    expect((await turn("And what about tomorrow?")).message).not.toMatch(/2026-12-04|Book Pilates/);
    expect(await listActions(sql, "sophie", "2026-12-02T13:00:00")).toEqual([]);
  });

  it("gives everyday guidance without acting or storing a goal, and honors a doctor hold", async () => {
    expect((await ask("What can you do?")).message).toContain("Help me move more");
    expect((await ask("How can I improve my mental health today?")).message).toContain("one minute");
    expect((await ask("Help me connect with someone")).message).toContain("How’s your week?");
    expect((await ask("Help me move more")).message).toContain("weekly target is 3");
    expect(await listActions(sql, "sophie", at)).toEqual([]);
    await ask("My leg is weaker");
    expect((await ask("Help me unwind")).level).toBe("see_doctor");
    expect((await ask("Help me move more")).message).not.toContain("available to book");
  });

  it("answers preference questions using this member’s current memory", async () => {
    await ask("I like Pilates");
    const read = await ask("What preferences have you remembered?");
    expect(read.message).toContain("You like Pilates");
    expect(read.actions).toEqual([]);
    expect((await ask("Tell me your preference")).message).toContain("you enjoy");
  });

  it("offers only available sessions, and resolves simultaneous sessions by venue", async () => {
    await sql`insert into session_instance (id, activity, date, start, name, area, spots_left, price_eur, duration_min)
      values ('same-time', 'pilates', '2026-12-04', '17:00', 'North Hall', 'North', 2, 0, 30),
             ('clash', 'pilates', '2026-12-04', '14:30', 'During work', 'West', 2, 0, 30),
             ('full', 'pilates', '2026-12-04', '19:00', 'Full Hall', 'West', 0, 0, 30)`;
    const options = await ask("Book Pilates on Friday");
    expect(options.actions).toEqual([]);
    expect(options.message).not.toMatch(/During work|Full Hall/);
    const choice = options.message.split("\n").find(line => line.includes('"North Hall"'));
    expect(choice).toBe('Book Pilates on 2026-12-04 at 17:00 at "North Hall"');
    expect((await ask(choice!)).actions).toMatchObject([{ sessionId: "same-time", outcome: "done" }]);
    await sql`update plan set weekly_dose = 1 where member_id = 'sophie'`;
    expect((await ask("Book Pilates on Friday")).message).toContain("couldn’t find");
  });

  it("keeps same-day and next-day lookups inside the requested day and excludes sessions already started", async () => {
    setNow("2026-12-04T12:31:00");
    const today = await ask("When is Pilates today?");
    expect(today.message).toContain("2026-12-04 at 17:00");
    expect(today.message).not.toContain("12:30");
    expect((await ask("When is Pilates tomorrow?")).message).not.toContain("2026-12-04");
    const next = await ask("When is Pilates next Friday?");
    expect(next.message).toContain("2026-12-11");
  });

  it("applies ease-off to a spoken search and ambiguous booking options", async () => {
    expect((await ask("I'm sore, when is swimming today?")).message).toContain("couldn’t find");
    await sql`insert into session_instance (id, activity, date, start, name, area, spots_left, price_eur, duration_min)
      values ('slow-swim', 'swimming', '2026-12-02', '19:00', 'South Pool', 'South', 2, 0, 30)`;
    const { saveAnswer } = await import("../src/server/move-together-private.ts");
    await saveAnswer(sql, { id: 'ease', memberId: 'sophie', momentId: 'mo-sophie-2', kind: 'afterwards',
      choice: 'fine', feeling: null, words: 'sore', at }, 'ease_off');
    const options = await ask("Book swimming today");
    expect(options.message).toContain("couldn’t find");
    expect(options.actions).toEqual([]);
  });

  it("learns the time correction separately from the activity, and offers quiet controls", async () => {
    const before = await recall(sql, "sophie", at);
    await ask("I like Pilates. It's the 12:30 slot that doesn't work");
    const after = await recall(sql, "sophie", at);
    expect(after.weights.activity).toEqual(before.weights.activity);
    expect(after.weights.hour["12:30"]).toBeLessThan(before.weights.hour["12:30"] ?? 0);
    expect((await ask("quiet this week"))?.message).toContain("Incognito");
  });
  it("pauses the current week only on an explicit request and honours her mandate", async () => {
    const paused = () => sql`select week from pause where member_id = 'sophie' order by week`;
    for (const words of ["stop", "Can I pause my week?", "Don't pause this week", "Pause this week if Marc does"]) {
      expect((await ask(words)).actions).toEqual([]);
    }
    expect(await paused()).toEqual([]);
    await setMandate(sql, "sophie", "pause_week", "never", null);
    expect((await ask("Pause my week")).actions).toMatchObject([{ action: "pause_week", origin: "said", outcome: "refused" }]);
    expect(await paused()).toEqual([]);
    await setMandate(sql, "sophie", "pause_week", "ask", null);
    expect((await ask("Please pause this week")).actions).toMatchObject([{ action: "pause_week", origin: "said", outcome: "done" }]);
    expect(await paused()).toMatchObject([{ week: "2026-11-30" }]);
  });

  it("keeps a spoken red flag in effect on a later explicit booking", async () => {
    expect((await ask("My leg is numb")).level).toBe("see_doctor");
    setNow("2026-12-02T12:26:00");
    const booking = await ask("Book Pilates on Friday at 12:30");
    expect(booking.actions).toMatchObject([{ action: "book", outcome: "refused", reason: "see_doctor" }]);
    for (const question of ["When is Pilates on Friday?", "Do I have any evening options?", "I'd like company", "Can you suggest a class?"]) {
      const suggestion = await ask(question);
      expect(suggestion.level).toBe("see_doctor");
      expect(suggestion.message).toMatch(/doctor/i);
      expect(suggestion.help).toHaveLength(2);
      expect(suggestion.actions).toEqual([]);
    }
    expect((await ask("What have I booked this week?")).message).toContain("no matching upcoming booking");
    expect((await ask("How was my sleep?")).message).not.toMatch(/doctor/i);
  });
});
