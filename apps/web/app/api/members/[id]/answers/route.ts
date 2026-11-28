// Answers a moment. Owners: ai (reading the answer, the care level, the memory) and Alex's lane (act()).
// Real: careLevel() puts the red-flag phrases first, and a yes to a booking goes through act() (decide(), then the
// booking and the friend's card through the same functions the manual routes use, then her private log).
// The gentler swap goes through swap(), one act() per step.
// STUB still: the moment comes from fixtures/moments.json, and the answer and memory weights aren't stored.
import { now } from "@base/core";
import { db } from "@base/db";
import { AnswerMoment, AnswerResult, type AgentAction, type Booking } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import { act, friendIdByName, swap } from "@/server/move-together-act.ts";
import { dayName } from "@/server/move-together-stub.ts";
import { careLevel, say } from "@/server/move-together-words.ts";
import moments from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, AnswerMoment);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  const moment = moments.find((m) => m.moment.id === input.momentId && m.moment.memberId === id)?.moment;
  if (!moment) return fail(404, `no moment ${input.momentId} for ${id}`);
  const words = input.words ?? "";
  const care = careLevel({ words, feelings: input.feeling ? [input.feeling] : [], read: null });
  const at = now();
  const lines: AgentAction[] = [];
  const last: { booking: Booking | null; start: string } = { booking: null, start: "" };

  const s = moment.session;
  const standing = moment.kind === "standing_offer";
  if (input.choice === "yes" && s && !standing && moment.action === "book") {
    const sql = db();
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
    const sql = db();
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

  const message =
    care === "see_doctor" ? say("seeDoctor")
    : standing && input.choice === "yes" && s ? say("standingSet", { activity: `${dayName(s.date)} ${s.activity}`, friend: moment.friendName ?? "a friend" })
    : last.booking ? say("booked", { start: last.start })
    : care === "ease_off" ? say("easeOff")
    : say("noted");
  return fixture(
    AnswerResult,
    {
      answer: { id: `an-${moment.id}`, memberId: id, momentId: moment.id, kind: moment.kind, choice: input.choice, feeling: input.feeling ?? null, words, at },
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
