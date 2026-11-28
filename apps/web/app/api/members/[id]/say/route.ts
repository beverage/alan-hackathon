// What she says to the companion — owners: ai (readIntent) and Alex's lane (act()). careLevel() on her words first, so
// a red flag gets the fixed doctor sentences and nothing is booked, whatever any model says. Then a booking she asks
// for goes through act() on the session she means, so decide() refuses anything outside her plan, and every refusal
// lands in her private log ("What I did for you").
// shortcut: activityIn() reads the activity by its words; swap in readIntent for requests beyond "book", and "stop".
import { now } from "@base/core";
import { db } from "@base/db";
import { SayResult, SayToCompanion } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { topicsIn, wearableAnswer } from "@/server/companion-context.ts";
import { act, refuse, sessionMeant } from "@/server/move-together-act.ts";
import { activityIn, planHasId, refusalText } from "@/server/move-together-stub.ts";
import { careLevel, say } from "@/server/move-together-words.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, SayToCompanion);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  const care = careLevel({ words: input.text, feelings: [], read: null });
  if (care === "see_doctor") {
    const line = await refuse(db(), id, "propose", "see_doctor", say("refused_see_doctor"), "said");
    return ok(SayResult, { level: care, message: say("seeDoctor"), help: [say("doctorToday"), say("emergency")], actions: [line] });
  }
  const activity = activityIn(input.text);
  if (!activity) {
    // A question about her own steps, sleep, heart rate or a slow week: her latest snapshot, in fixed sentences.
    const answer = topicsIn(input.text).length ? await wearableAnswer(db(), id, now().slice(0, 10), input.text) : null;
    return ok(SayResult, { level: care, message: answer ?? say("noted"), help: [], actions: [] });
  }

  const sql = db();
  const sessionId = await sessionMeant(sql, activity.id, input.text);
  if (!sessionId) {
    // shortcut: the plan check here reads fixtures/plan.json; act() reads her plan row once there is a session.
    if (planHasId(activity.id)) return ok(SayResult, { level: care, message: say("notInPlanYet", { activity: activity.label }), help: [], actions: [] });
    const line = await refuse(sql, id, "book", "outside_plan", refusalText("outside_plan", activity.label), "said");
    return ok(SayResult, { level: care, message: line.text, help: [], actions: [line] });
  }
  const made = await act(sql, { memberId: id, action: "book", sessionId, origin: "said", herYes: true, care });
  if (!made) return fail(404, `no member ${id}`);
  // The log line is the answer: "Booked Pilates, Friday 12:30." or the refusal and its reason.
  return ok(SayResult, { level: care, message: made.line.text, help: [], actions: [made.line] });
}
