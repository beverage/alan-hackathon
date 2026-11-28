// Move Together's AI functions. Each is one model call through extract or reply in @base/core (8 s timeout,
// fallback, schema check), followed by the plain-code guard its spec names. The model suggests; this code decides.
// The model receives one moment at a time, with no name and no id (companion.md, section 3).
// With MODEL_PROVIDER=stub the fixtures registered below answer, so every lane works without a key.
import { addStubAnswers, extract, reply, type Provider, type Result } from "@base/core";
import {
  DraftPlanOutput,
  PickedChoice,
  type PickChoice,
  RankSessionsOutput,
  ReadFeedbackOutput,
  ReadIntentOutput,
  type ActivityType,
  type MomentKind,
  type NudgeOutput,
  type SessionInstance,
} from "@base/shared";
import draftPlanFixture from "../../../../packs/move-together/fixtures/draft-plan.json" with { type: "json" };
import rankFixture from "../../../../packs/move-together/fixtures/rank-sessions.json" with { type: "json" };
import feedbackFixture from "../../../../packs/move-together/fixtures/read-feedback.json" with { type: "json" };
import nudgeFixture from "../../../../packs/move-together/fixtures/nudge.json" with { type: "json" };
import intentFixture from "../../../../packs/move-together/fixtures/read-intent.json" with { type: "json" };
import { hasCompanionNever, hasHealthWord, momentLine, say } from "./move-together-words.ts";

addStubAnswers({
  "move-together.draftPlan": JSON.stringify(draftPlanFixture),
  "move-together.rankSessions": JSON.stringify(rankFixture),
  "move-together.readFeedback": JSON.stringify(feedbackFixture),
  "move-together.wordMoment": "{friend} is going to {activity} at {start}. Want to go together?",
  "move-together.writeNudge.member": nudgeFixture.forMember,
  "move-together.readIntent": JSON.stringify(intentFixture),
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

/** The only fields of a candidate the model reads. A field added to SessionInstance stays out until listed here. */
export const forModel = (c: Candidate) => ({
  id: c.id, activity: c.activity, name: c.name, area: c.area, date: c.date, start: c.start,
  durationMin: c.durationMin, priceEur: c.priceEur, spotsLeft: c.spotsLeft, friendsGoing: c.friendsGoing,
});

/** Candidates arrive already filtered by plain code (move-together-sessions.ts: plan, care level, calendar, memory,
 *  spots left) and in the fixed order. The model reads only the timetable fields listed in `forModel` and how many
 *  friends go: never a name, a member id (`createdBy`) or a memory weight (companion.md, section 13, check 4).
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
    input: `Plan:\n${input.plan}\n\nCandidates:\n${JSON.stringify(input.candidates.map(forModel))}`,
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

// ── readChoice — owner: ai ───────────────────────────────────────────────────────────────────────────────────────

/** The model reads which of a card's choices her words mean ("that was great" is "Loved it"). Plain code checks it:
 *  only an id that was offered counts, anything else (a timeout too) is null and nothing is chosen for her. */
export async function readChoice(model: Provider, input: PickChoice): Promise<string | null> {
  const { value } = await extract(model, {
    task: "move-together.readChoice",
    instructions:
      "A member answered a card from an activity companion out loud. The card offers the choices listed. Say which one choice her words mean, by its id. Go by meaning, not exact words: 'that was great' means a choice like 'Loved it', 'no thanks' means a choice like 'Not now'. If her words are a question, a new request, or do not clearly answer the card, the choice is null. Never guess.",
    input: JSON.stringify(input),
    schema: PickedChoice,
    fallback: { choice: null },
  });
  return input.choices.some((c) => c.id === value.choice) ? value.choice : null;
}

// ── wordMoment (companion.md, section 4) — owner: ai ─────────────────────────────────────────────────────────────

const blanksIn = (text: string) => [...new Set([...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]!))];

/** Plain code has decided the moment. The model words it as a template with blanks ({friend}, {activity}, {start}…)
 *  that plain code fills, so no name and no value reaches the model. It gets a meaning to keep, written with blanks:
 *  `meaning` when the caller has one (the card's own text with its values taken out), else the moment's fixed line.
 *  The blanks it may use are `blanks`, or with a `meaning` only those that meaning uses. Null when the model fails,
 *  uses a blank it may not, speaks to {friend} instead of to her, names a condition or a medication, or when the fixed
 *  line needs a blank that isn't available. */
export async function wordTemplate(
  model: Provider,
  input: { kind: MomentKind; blanks: string[]; level: "carry_on" | "ease_off"; meaning?: string },
): Promise<string | null> {
  let meaning: string;
  try {
    meaning = input.meaning ?? momentLine(input.kind, Object.fromEntries(input.blanks.map((b) => [b, `{${b}}`])));
  } catch {
    return null; // the fixed line needs a value plain code doesn't have for this card
  }
  const allowed = input.meaning ? blanksIn(meaning).filter((b) => input.blanks.includes(b)) : input.blanks;
  if (input.meaning && blanksIn(meaning).some((b) => !allowed.includes(b))) return null;
  const answer = await reply(model, {
    task: "move-together.wordMoment",
    instructions: `You are an activity companion speaking to the member herself, in the second person. Say the same as this, in one or two short, warm sentences of your own: "${meaning}" Keep it a question when it is one, since her answer buttons depend on it. ${input.level === "ease_off" ? "She is taking it gently this week. " : ""}{friend} is her friend, never the person you speak to: never start with or greet {friend}. Use only these blanks, written in braces: ${allowed.join(", ") || "none"}. No guilt, no health advice, never a condition or a medication.`,
    input: JSON.stringify({ kind: input.kind, blanks: allowed }),
    fallback: "",
    maxLength: 200,
  });
  const text = answer.value.trim();
  if (answer.source === "fallback" || !text) return null;
  if (input.kind === "dose_reached" && !text.includes("{dose}")) return null;
  if (blanksIn(text).some((b) => !allowed.includes(b)) || hasCompanionNever(text)) return null;
  if (/^\W*(?:(?:hey|hi|hello|dear)\W+)?\{friend\}\s*[,!:]/i.test(text)) return null; // greets the friend, not her
  if (meaning.includes("?") && !text.includes("?")) return null; // her answer buttons need the question kept
  return text;
}

/** Fills a template's blanks from `vars`; null when one has no value. */
export function fillTemplate(template: string, vars: Record<string, string | number>): string | null {
  let missing = false;
  const text = template.replace(/\{(\w+)\}/g, (_, b: string) => (b in vars ? String(vars[b]) : ((missing = true), "")));
  return missing ? null : text;
}

/** wordTemplate, filled at once; the fixed line when the model's wording is refused. For a caller that words a line
 *  and shows it straight away, with no card to store it on (the tests use it to check what reaches the model). The
 *  companion's cards go through wordDue (move-together-wording.ts), which stores the template instead. */
export async function wordMoment(
  model: Provider,
  input: { kind: MomentKind; vars: Record<string, string | number>; level: "carry_on" | "ease_off" },
): Promise<string> {
  const template = await wordTemplate(model, { kind: input.kind, blanks: Object.keys(input.vars), level: input.level });
  return (template && fillTemplate(template, input.vars)) ?? momentLine(input.kind, input.vars);
}

// ── readIntent (companion.md, section 12) — owner: ai ────────────────────────────────────────────────────────────

/** Reads what she said: yes, no, later, a reason, or a request. The caller checks careLevel() on her words first, so a
 *  red flag never depends on this call, and sends any request through act(), which alone decides. */
export async function readIntent(model: Provider, input: { text: string; moment: MomentKind | null }): Promise<Result<ReadIntentOutput>> {
  return extract(model, {
    task: "move-together.readIntent",
    instructions:
      "A member speaks to her activity companion. Say whether she answers yes, no or later; gives a reason (not for me, bad time, not feeling well); or asks for something (book, move a booking, free a spot, pause the week, stop), with the activity and weekday she named. Never diagnose.",
    input: JSON.stringify(input),
    schema: ReadIntentOutput,
    fallback: { kind: "none", reason: null, request: null },
  });
}

// ── writeNudge (thryve-plan.md, T3) — owner: ai ──────────────────────────────────────────────────────────────────

/** Plain code has already decided that a nudge is sent and to whom. The model words only the member's line; what the
 *  friend reads is always the fixed sentence, because the model never writes what another person reads. */
export async function writeNudge(
  model: Provider,
  input: { member: string; friend: string; activity: string; start: string },
): Promise<NudgeOutput> {
  const vars = { member: input.member, friend: input.friend, activity: input.activity, start: input.start };
  const forMember = await reply(model, {
    task: "move-together.writeNudge.member",
    instructions: "One short, warm sentence inviting the member to a session a friend is going to. No guilt, no health advice.",
    input: JSON.stringify(vars),
    fallback: say("nudgeMember", vars),
    maxLength: 160,
  });
  return { forMember: forMember.value, forFriend: say("nudgeFriend", vars) };
}
