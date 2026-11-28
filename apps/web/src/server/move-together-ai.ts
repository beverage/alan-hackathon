// Move Together's AI functions. Each is one model call through extract or reply in @base/core (8 s timeout,
// fallback, schema check), followed by the plain-code guard its spec names. The model suggests; this code decides.
// The model receives one moment at a time, with no name and no id (companion.md, section 3).
// With MODEL_PROVIDER=stub the fixtures registered below answer, so every lane works without a key.
import { addStubAnswers, extract, reply, type Provider, type Result } from "@base/core";
import {
  DraftPlanOutput,
  RankSessionsOutput,
  ReadFeedbackOutput,
  type ActivityType,
  type MomentKind,
  type NudgeOutput,
  type SessionInstance,
} from "@base/shared";
import draftPlanFixture from "@packs/move-together/fixtures/draft-plan.json" with { type: "json" };
import rankFixture from "@packs/move-together/fixtures/rank-sessions.json" with { type: "json" };
import feedbackFixture from "@packs/move-together/fixtures/read-feedback.json" with { type: "json" };
import nudgeFixture from "@packs/move-together/fixtures/nudge.json" with { type: "json" };
import { hasCompanionNever, hasHealthWord, momentLine, say } from "./move-together-words.ts";

addStubAnswers({
  "move-together.draftPlan": JSON.stringify(draftPlanFixture),
  "move-together.rankSessions": JSON.stringify(rankFixture),
  "move-together.readFeedback": JSON.stringify(feedbackFixture),
  "move-together.wordMoment": "{friend} is going to {activity} at {start}. Want to go together?",
  "move-together.writeNudge.member": nudgeFixture.forMember,
  "move-together.writeNudge.friend": nudgeFixture.forFriend,
});

// ── draftPlan (spec 1) — owner: ai ───────────────────────────────────────────────────────────────────────────────

/** Guard: every activity must be in the HAS table as suitable. Anything restricted or not listed rejects the draft. */
export async function draftPlan(
  model: Provider,
  input: { summary: string; activities: ActivityType[] },
): Promise<Result<DraftPlanOutput>> {
  const suitable = input.activities.filter((a) => a.backPainStatus === "suitable");
  const fallback: DraftPlanOutput = {
    limits: [],
    weeklyDose: 2,
    activityTypes: suitable.slice(0, 2).map((a) => ({ activityId: a.id, reason: say("notPersonalised"), source: "HAS" })),
  };
  const answer = await extract(model, {
    task: "move-together.draftPlan",
    instructions:
      "Draft an activity plan for a member with chronic low back pain, for a clinician to approve. Use only activities from the list. Give limits, a weekly dose, and 2 to 3 activities, each with a short reason and its HAS source.",
    input: `Member summary:\n${input.summary}\n\nActivities (HAS table):\n${JSON.stringify(input.activities)}`,
    schema: DraftPlanOutput,
    fallback,
  });
  const allowed = new Set(suitable.map((a) => a.id));
  const bad = answer.value.activityTypes.find((a) => !allowed.has(a.activityId));
  if (answer.source === "model" && bad) return { value: fallback, source: "fallback", reason: `not suitable: ${bad.activityId}` };
  return answer;
}

// ── rankSessions (spec 2) — owner: ai ────────────────────────────────────────────────────────────────────────────

export type Candidate = SessionInstance & { friendsGoing: number };
type Ranked = RankSessionsOutput["items"];

/** Candidates arrive already filtered by plain code (plan, budget, free slots) and in the fixed order.
 *  Guard: only candidates, no duplicates, and no health word in any shared reason; otherwise the fixed order. */
export async function rankSessions(
  model: Provider,
  input: { plan: string; candidates: Candidate[] },
): Promise<Result<Ranked>> {
  const fixedOrder: Ranked = input.candidates.map((c) => ({
    sessionId: c.id,
    privateReason: say("rankFallback"),
    sharedReason: say("rankFallback"),
  }));
  const answer = await extract(model, {
    task: "move-together.rankSessions",
    instructions:
      "Rank these sessions for the member. Give each a private reason, which may mention their plan, and a shared reason that friends may read: never a health word, never their plan.",
    input: `Plan:\n${input.plan}\n\nCandidates:\n${JSON.stringify(input.candidates)}`,
    schema: RankSessionsOutput,
    fallback: { items: fixedOrder },
  });
  if (answer.source === "fallback") return { value: fixedOrder, source: "fallback", reason: answer.reason };
  const ids = new Set(input.candidates.map((c) => c.id));
  const items = answer.value.items;
  const reject = (reason: string): Result<Ranked> => ({ value: fixedOrder, source: "fallback", reason });
  const unknown = items.find((i) => !ids.has(i.sessionId));
  if (unknown) return reject(`not a candidate: ${unknown.sessionId}`);
  if (new Set(items.map((i) => i.sessionId)).size !== items.length) return reject("duplicate session");
  if (items.some((i) => hasHealthWord(i.sharedReason))) return reject("health word in a shared reason");
  return { value: items, source: "model" };
}

// ── readFeedback (companion.md, section 4) — owner: ai ───────────────────────────────────────────────────────────

/** The model reads her answer. It never decides the care level: careLevel() in move-together-words.ts does, and checks
 *  the red-flag phrases before anything the model says. */
export async function readFeedback(
  model: Provider,
  input: { kind: MomentKind; activity: string | null; choice: string; words: string },
): Promise<Result<ReadFeedbackOutput>> {
  const fallback: ReadFeedbackOutput = { liked: null, pain: "unknown", tired: false, timeConflict: false };
  return extract(model, {
    task: "move-together.readFeedback",
    instructions:
      "Read a member's short answer after a question from an activity companion. Say whether she liked the session, whether pain went up, down or stayed the same, whether she is tired, and whether the time did not suit her. Negations count: 'no pain' is not pain up. Never diagnose.",
    input: JSON.stringify(input),
    schema: ReadFeedbackOutput,
    fallback,
  });
}

// ── wordMoment (companion.md, section 4) — owner: ai ─────────────────────────────────────────────────────────────

/** Plain code has decided the moment. The model words it with blanks ({friend}, {activity}, {start}, {dose}) that
 *  plain code fills, so no name reaches the model. Guard: no condition, no medication, no unknown blank; else the
 *  fixed line. */
export async function wordMoment(
  model: Provider,
  input: { kind: MomentKind; vars: Record<string, string | number>; level: "carry_on" | "ease_off" },
): Promise<string> {
  const fallback = momentLine(input.kind, input.vars);
  const answer = await reply(model, {
    task: "move-together.wordMoment",
    instructions: `One short, warm sentence from an activity companion. Moment: ${input.kind}. ${input.level === "ease_off" ? "She is taking it gently this week. " : ""}Use only these blanks, written in braces: ${Object.keys(input.vars).join(", ")}. No guilt, no health advice, never a condition or a medication.`,
    input: JSON.stringify({ kind: input.kind, blanks: Object.keys(input.vars) }),
    fallback,
    maxLength: 160,
  });
  if (answer.source === "fallback") return fallback;
  const blanks = [...answer.value.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!);
  if (blanks.some((b) => !(b in input.vars)) || hasCompanionNever(answer.value)) return fallback;
  return answer.value.replace(/\{(\w+)\}/g, (_, b: string) => String(input.vars[b]));
}

// ── writeNudge (thryve-plan.md, T3) — owner: ai ──────────────────────────────────────────────────────────────────

/** Plain code has already decided that a nudge is sent and to whom. The model only words it.
 *  Guard: no health word in what the friend reads; otherwise the fixed sentence. */
export async function writeNudge(
  model: Provider,
  input: { member: string; friend: string; activity: string; start: string },
): Promise<NudgeOutput> {
  const vars = { member: input.member, friend: input.friend, activity: input.activity, start: input.start };
  const [forMember, forFriend] = await Promise.all([
    reply(model, {
      task: "move-together.writeNudge.member",
      instructions: "One short, warm sentence inviting the member to a session a friend is going to. No guilt, no health advice.",
      input: JSON.stringify(vars),
      fallback: say("nudgeMember", vars),
      maxLength: 160,
    }),
    reply(model, {
      task: "move-together.writeNudge.friend",
      instructions: "One short sentence asking a friend to invite the member along to a session. Never a health word, never why.",
      input: JSON.stringify(vars),
      fallback: say("nudgeFriend", vars),
      maxLength: 160,
    }),
  ]);
  return {
    forMember: forMember.value,
    forFriend: hasHealthWord(forFriend.value) ? say("nudgeFriend", vars) : forFriend.value,
  };
}
