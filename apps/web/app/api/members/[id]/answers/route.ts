// STUB: answers a moment from fixtures/moments.json — owner: ai (reading the answer, the care level, the memory),
// game (the booking and the Berries). The care level is already the real plain code: careLevel() checks the red-flag
// phrases first, so a red flag always gets the fixed doctor sentences and no booking. The real route also calls
// readFeedback, stores the answer and the memory weights in the private store, and books through the bookings logic.
import { now } from "@base/core";
import { AnswerMoment, AnswerResult } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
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
  const level = careLevel({ words, feelings: input.feeling ? [input.feeling] : [], read: null });
  const at = now();
  const book = level !== "see_doctor" && input.choice === "yes" && moment.session;
  const message =
    level === "see_doctor" ? say("seeDoctor") : book ? say("booked", { start: moment.session!.start }) : level === "ease_off" ? say("easeOff") : say("noted");
  return fixture(
    AnswerResult,
    {
      answer: { id: `an-${moment.id}`, memberId: id, momentId: moment.id, kind: moment.kind, choice: input.choice, feeling: input.feeling ?? null, words, at },
      level,
      message,
      help: level === "see_doctor" ? [say("doctorToday"), say("emergency")] : [],
      booking: book ? { id: `bk-${id}-${moment.session!.id}`, memberId: id, sessionId: moment.session!.id, createdAt: at, source: "app" } : null,
      berries: moment.kind === "afterwards" ? 2 : 0,
    },
    { status: 201 },
  );
}
