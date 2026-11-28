// STUB: what she says to the companion — owner: ai (readIntent) and Alex's lane (act()). Already the real plain code:
// careLevel() on her words first, so a red flag gets the fixed doctor sentences and nothing is booked, whatever any
// model says; then decide() on a booking she asks for, so an activity outside her plan is refused and logged.
// The real route reads her words with readIntent (instead of activityIn) and, for an allowed request, ranks sessions.
import { now } from "@base/core";
import { SayResult, SayToCompanion, type AgentAction } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import { decide } from "@/server/move-together-delegate.ts";
import { activityIn, levelOf, planHasId, refusalText, stubMember } from "@/server/move-together-stub.ts";
import { careLevel, say } from "@/server/move-together-words.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, SayToCompanion);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  const at = now();
  const care = careLevel({ words: input.text, feelings: [], read: null });
  const line = (l: Pick<AgentAction, "action" | "outcome" | "reason" | "text">): AgentAction => ({
    id: `ac-said-${at}`, memberId: id, origin: "said", sessionId: null, at, undoUntil: null, ...l,
  });
  if (care === "see_doctor") {
    const actions = [line({ action: "propose", outcome: "refused", reason: "see_doctor", text: say("refused_see_doctor") })];
    return fixture(SayResult, { level: care, message: say("seeDoctor"), help: [say("doctorToday"), say("emergency")], actions });
  }
  const activity = activityIn(input.text);
  if (!activity) return fixture(SayResult, { level: care, message: say("noted"), help: [], actions: [] });
  const d = decide({
    action: "book", origin: "said", herYes: true, level: levelOf("book"), care,
    incognito: stubMember.incognito, sharing: stubMember.sharing, inPlan: planHasId(activity.id), doseLeft: 3,
  });
  if (d.reason) {
    const text = refusalText(d.reason, activity.label);
    return fixture(SayResult, { level: care, message: text, help: [], actions: [line({ action: "book", outcome: "refused", reason: d.reason, text })] });
  }
  return fixture(SayResult, { level: care, message: say("notInPlanYet", { activity: activity.label }), help: [], actions: [] });
}
