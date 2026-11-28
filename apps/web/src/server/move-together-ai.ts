// Move Together's four AI functions. Each is one model call through extract or reply in @base/core (8 s timeout,
// fallback, schema check), followed by the plain-code guard its spec names. The model suggests; this code decides.
// With MODEL_PROVIDER=stub the fixtures registered below answer, so every lane works without a key.
import { addStubAnswers, extract, reply, type Provider, type Result } from "@base/core";
import {
  CheckupSignals,
  DraftPlanOutput,
  RankSessionsOutput,
  type ActivityType,
  type NudgeOutput,
  type SessionInstance,
} from "@base/shared";
import draftPlanFixture from "@packs/move-together/fixtures/draft-plan.json" with { type: "json" };
import rankFixture from "@packs/move-together/fixtures/rank-sessions.json" with { type: "json" };
import checkupFixture from "@packs/move-together/fixtures/read-checkup.json" with { type: "json" };
import nudgeFixture from "@packs/move-together/fixtures/nudge.json" with { type: "json" };
import { hasHealthWord, hasWorryingPhrase, say } from "./move-together-words.ts";

addStubAnswers({
  "move-together.draftPlan": JSON.stringify(draftPlanFixture),
  "move-together.rankSessions": JSON.stringify(rankFixture),
  "move-together.readCheckup": JSON.stringify(checkupFixture),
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

// ── readCheckup (spec 5) — owner: ai ─────────────────────────────────────────────────────────────────────────────

/** The model reads the words; the phrase list always wins for a worrying symptom. Whether to flag is decided by the
 *  caller in plain code (a rise of 2 or more, or painUp), never here. */
export async function readCheckup(
  model: Provider,
  input: { pain: number; previousPain: number | null; words: string },
): Promise<Result<CheckupSignals>> {
  const fallback: CheckupSignals = { painUp: false, wantsChange: false, worryingSymptom: false, nothingToDo: false };
  const answer = await extract(model, {
    task: "move-together.readCheckup",
    instructions:
      "Read a weekly check-up from a member with chronic low back pain. Say whether pain went up, whether they want a change, whether they describe a worrying symptom, or whether there is nothing to do. Negations count: 'no pain' is not pain up.",
    input: JSON.stringify(input),
    schema: CheckupSignals,
    fallback,
  });
  return hasWorryingPhrase(input.words) ? { ...answer, value: { ...answer.value, worryingSymptom: true } } : answer;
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
