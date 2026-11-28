// STUB: answers a moment from fixtures/moments.json — owner: ai (reading the answer, the care level, the memory) and
// Alex's lane (act(): the booking, the messages, the log). The checks are already the real plain code: careLevel()
// puts the red-flag phrases first, and decide() checks the plan, the doctor boundary, incognito and sharing, then the
// mandate, before each action. The real route then does each action through the same functions the manual routes use,
// and writes the answer, the memory weights and one row per line of the private log to the private store.
import { now } from "@base/core";
import { AnswerMoment, AnswerResult, type AgentAction, type Booking, type DelegateAction } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import { decide } from "@/server/move-together-delegate.ts";
import { dayName, levelOf, planHasLabel, refusalText, stubMember, undoUntil } from "@/server/move-together-stub.ts";
import { careLevel, say } from "@/server/move-together-words.ts";
import moments from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const dynamic = "force-dynamic";

type Session = { id: string; activity: string; date: string; start: string };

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

  /** One action through decide(), logged whatever the outcome. */
  const act = (action: DelegateAction, text: string, s: Session | null, gentler?: boolean): boolean => {
    const d = decide({
      action, origin: "proposal", herYes: true, level: levelOf(action), care,
      incognito: stubMember.incognito, sharing: stubMember.sharing,
      inPlan: s ? planHasLabel(s.activity) : undefined, doseLeft: 3, gentler,
    });
    const done = d.outcome === "done";
    lines.push({
      id: `ac-${moment.id}-${lines.length + 1}`, memberId: id, action, origin: "proposal", outcome: d.outcome, reason: d.reason,
      text: d.reason ? refusalText(d.reason, s?.activity ?? "That") : text, sessionId: s?.id ?? null, at,
      undoUntil: done && s && action !== "tell_friend" ? undoUntil(at, s.date, s.start) : null,
    });
    if (done && action === "book" && s) {
      last.booking = { id: `bk-${id}-${s.id}`, memberId: id, sessionId: s.id, createdAt: at, source: "app" };
      last.start = s.start;
    }
    return done;
  };
  const vars = (s: Session) => ({ member: "Sophie", activity: s.activity, day: dayName(s.date), start: s.start });
  const tell = (friend: string | null, message: string, s: Session) =>
    friend && act("tell_friend", say("logTold", { friend, message }), s);

  const s = moment.session;
  const standing = moment.kind === "standing_offer";
  if (input.choice === "yes" && s && !standing && moment.action === "book") {
    if (act("book", say("logBooked", vars(s)), s)) tell(moment.friendName, say("tellFriendJoining", vars(s)), s);
  }
  if (input.choice === "yes" && s && moment.action === "swap_gentler" && moment.replaces) {
    const r = moment.replaces;
    const gate = decide({ action: "swap_gentler", origin: "proposal", herYes: true, level: levelOf("swap_gentler"), care, incognito: stubMember.incognito, sharing: stubMember.sharing, inPlan: planHasLabel(s.activity), gentler: true });
    if (gate.outcome === "done" && act("release_spot", say("logReleased", vars(r)), r)) {
      tell(r.friendName, say("tellFriendCantMake", vars(r)), r);
      if (act("book", say("logBooked", vars(s)), s, true)) tell(moment.friendName, say("tellFriendJoining", vars(s)), s);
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
