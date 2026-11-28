// Answers a moment. Owners: ai (reading the answer, the care level, the memory) and Alex's lane (act()).
// Real: careLevel() puts the red-flag phrases first, and a yes to a booking goes through act() (decide(), then the
// booking and the friend's card through the same functions the manual routes use, then her private log).
// The gentler swap goes through swap(), one act() per step.
// The standing offer is real: a yes sets the standing booking in her mandate (move-together-standing.ts).
// Memory is real: each answer moves the weights through eventFor() and remember(), and her words are kept as a line.
// Real: the moment comes from the private store (it must have come by now()), and every answer is kept there with its
// care level, so the moment route stops showing the card and later care reads it (latestCare).
// After a "not this one", raiseWhy() writes the two_declines card when backOff() says to ask why (ai lane).
import { randomUUID } from "node:crypto";
import { now } from "@base/core";
import { db } from "@base/db";
import { AnswerMoment, AnswerResult, type AgentAction, type Booking } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import { act, actPauseWeek, friendIdByName, swap } from "@/server/move-together-act.ts";
import { setStanding } from "@/server/move-together-standing.ts";
import { offerExpired, raiseWhy } from "@/server/move-together-companion.ts";
import { eventFor } from "@/server/move-together-memory.ts";
import { saveChatTurn, setMorningAgenda, findMoment, latestCare, recentFeelings, remember, rememberWords, saveAnswer, sessionFacts, stricter } from "@/server/move-together-private.ts";
import { isMorningAgenda } from "@/server/private-card.ts";
import { isWearableCheck } from "@/server/wearable-check-in.ts";
import { dayName } from "@/server/move-together-stub.ts";
import { careLevel, say } from "@/server/move-together-words.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, AnswerMoment);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  const at = now();
  const sql = db();
  const moment = await findMoment(sql, id, input.momentId, at);
  if (!moment) return fail(404, `no moment ${input.momentId} for ${id}`);
  const agenda = isMorningAgenda(moment.id);
  const wearable = isWearableCheck(moment.id);
  if ((wearable || agenda) && !moment.choices.some(choice => choice.id === input.choice)) return fail(400, "Unknown check-in choice.");
  const dismiss = wearable && input.choice === "dismiss";
  const words = dismiss ? "" : input.words ?? "";
  const feeling = dismiss ? null : input.feeling ?? null;
  // Her scores of the last two days count too: two days at 4 or lower is ease off (companion.md, section 5).
  const feelings = [...(await recentFeelings(sql, id, at)), ...(feeling ? [feeling] : [])];
  const reading = careLevel({ words, feelings, read: null });
  // What this answer says, but never gentler than what she has already told the companion: a plain yes after a red
  // flag books nothing.
  const care = stricter(reading, await latestCare(sql, id, at));
  if (input.choice === "yes" && care !== "see_doctor") {
    if (offerExpired(moment, at)) return fail(409, say("sessionStarted"));
    if (moment.socialPaused) return fail(409, say("socialOfferPaused"));
  }
  const answer = { id: `an-${randomUUID()}`, memberId: id, momentId: moment.id, kind: moment.kind, choice: input.choice, feeling, words, at };
  await saveAnswer(sql, answer, reading);
  if (agenda && input.choice === "turn_off") await setMorningAgenda(sql, id, null, at);
  const lines: AgentAction[] = [];
  const last: { booking: Booking | null; start: string } = { booking: null, start: "" };

  const s = moment.session;
  const standing = moment.kind === "standing_offer";
  if (moment.kind === "week_at_risk" && input.choice === "pause_week") {
    const paused = await actPauseWeek(sql, { memberId: id, week: moment.at.slice(0, 10), origin: "proposal", herYes: true, care });
    if ("error" in paused) return fail(paused.status, paused.error);
    lines.push(paused.line);
  }
  if (input.choice === "yes" && s && !standing && moment.action === "book") {
    const made = await act(sql, { memberId: id, action: "book", sessionId: s.id, origin: "proposal", herYes: true, care });
    if (!made) return fail(404, `no member ${id} or session ${s.id}`);
    lines.push(made.line);
    last.booking = made.booking;
    last.start = s.start;
    const friendId = made.booking && moment.friendName ? await friendIdByName(sql, id, moment.friendName) : null;
    const told = friendId ? await act(sql, { memberId: id, action: "tell_friend", friendId, sessionId: s.id, origin: "proposal", herYes: true, care }) : null;
    if (told) lines.push(told.line);
  }
  if (input.choice === "yes" && s && moment.action === "swap_gentler" && moment.replaces) {
    const r = moment.replaces;
    const friendOf = async (name: string | null) => (name ? friendIdByName(sql, id, name) : null);
    const done = await swap(sql, {
      memberId: id, from: r.id, fromFriendId: await friendOf(r.friendName), to: s.id, toFriendId: await friendOf(moment.friendName), care,
    });
    if (!done) return fail(404, `no member ${id} or session ${s.id}`);
    lines.push(...done.lines);
    if (done.booking) {
      last.booking = done.booking;
      last.start = s.start;
    }
  }

  // What she showed the companion. Whatever act() decided: a refused yes still says she'd like it.
  const facts = s ? await sessionFacts(sql, s.id) : null;
  const friendId = moment.friendName ? await friendIdByName(sql, id, moment.friendName) : null;
  const event = eventFor({ kind: moment.kind, action: moment.action }, input.choice, facts, friendId);
  if (event) await remember(sql, id, event, at, moment.id);
  // A yes to the standing offer: book becomes "just do it" for this session pattern, with this friend (section 12).
  if (standing && input.choice === "yes" && s && care !== "see_doctor") await setStanding(sql, id, s.id, friendId);
  if (words)
    await rememberWords(sql, id, moment.id, facts && moment.kind === "afterwards"
      ? say("memoryAnswer", { words, day: dayName(facts.date), activity: facts.label })
      : say("memoryAnswerPlain", { words, day: dayName(at.slice(0, 10)) }), at);
  // Two declines of the same activity or hour: the companion asks why, once (section 12, backing off). Not after a
  // red flag: then it only shows the doctor line.
  if (input.choice === "not_this_one" && care !== "see_doctor") await raiseWhy(sql, id, at);

  const message =
    care === "see_doctor" ? say("seeDoctor")
    : agenda && input.choice === "turn_off" ? say("agendaOff")
    : standing && input.choice === "yes" && s ? say("standingSet", { activity: `${dayName(s.date)} ${s.activity}`, friend: moment.friendName ?? "a friend" })
    : lines[0]?.action === "pause_week" ? lines[0].text
    : last.booking ? say("booked", { start: last.start })
    : moment.action === "swap_gentler" && lines[0]?.outcome === "refused" ? lines[0].text
    : care === "ease_off" ? say("easeOff")
    : say("noted");
  const choice = moment.choices.find(c => c.id === input.choice)?.label ?? input.choice;
  const response = [choice, feeling == null ? "" : `Feeling ${feeling}/10`, words].filter(Boolean).join(". ");
  await saveChatTurn(sql, id, at, `Mo asked: ${wearable ? "Private device check-in" : moment.text}\nMember: ${response}`, message, null, wearable);
  return fixture(
    AnswerResult,
    {
      answer,
      level: care,
      message,
      help: care === "see_doctor" ? [say("doctorToday"), say("emergency")] : [],
      booking: last.booking,
      berries: moment.kind === "afterwards" ? 2 : 0,
      actions: lines,
    },
    { status: 201 },
  );
}
