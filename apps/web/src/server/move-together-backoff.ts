// Backing off (companion.md, section 12), in plain code over her answers to proposals. moments() asks backOff()
// before it proposes anything, and dropsToAsk() before act() trusts an "auto". No model, no database: the caller
// reads her moments and answers from the private store. Owner: Alex's lane (cards/game.md).
import type { AgentAction, DelegateAction } from "@base/shared";

/** One proposal and what she did with it. `ignored`: the engine marks it once it lapses unanswered. `expired`: a card
 *  that only asks (no action behind its yes) lapsed unanswered; it never counts as ignored. */
export type Proposal = {
  id: string;
  kind: string;
  at: string;
  activity: string | null;
  /** Session start, "HH:mm". */
  start: string | null;
  status: "open" | "accepted" | "declined" | "later" | "ignored" | "expired";
  choice: string | null;
  feeling: number | null;
  answeredAt: string | null;
  /** A "not now" proposal shown again. */
  repeatOf?: string | null;
};

export type BackOff = {
  /** No new proposal before this time; null when she may hear from the companion. */
  quietUntil: string | null;
  /** True for the seven days after two ignored proposals in a row: the toy shows no dot. */
  silent: boolean;
  /** Activities whose weight drops in the ranking. */
  lessOf: string[];
  /** Ask why once (the two_declines moment), about this activity or this hour. */
  askWhy: { activity: string | null; start: string | null } | null;
  /** A "not now" proposal that may come back once, from this time. */
  again: { id: string; from: string } | null;
};

const plus = (t: string, hours: number): string => {
  const d = new Date(`${t}Z`);
  d.setUTCHours(d.getUTCHours() + hours);
  return d.toISOString().slice(0, 19);
};
const nextDay = (t: string): string => `${plus(`${t.slice(0, 10)}T00:00:00`, 24).slice(0, 10)}T00:00:00`;
const later = (a: string | null, b: string): string => (a && a > b ? a : b);

/** What the companion holds back at `now`, from her history (any order). */
export function backOff(history: Proposal[], now: string): BackOff {
  const past = history.filter((p) => p.at <= now).sort((x, y) => (x.at < y.at ? -1 : 1));
  let quiet: string | null = null;
  const lessOf = new Set<string>();

  for (const p of past) {
    const answered = p.answeredAt ?? p.at;
    if (p.choice === "not_this_one" && p.activity) {
      lessOf.add(p.activity);
      quiet = later(quiet, nextDay(answered));
    }
    if (p.choice === "not_feeling_well" || (p.feeling !== null && p.feeling <= 4)) quiet = later(quiet, plus(answered, 48));
  }

  // "Two proposals in a row": a card that only asked and lapsed (`expired`, an unanswered "How did it go?") is not a
  // proposal, so it neither counts nor breaks the run. Any answer she gave does break it.
  const decided = past.filter((p) => p.status !== "open" && p.status !== "expired");
  const [a, b] = decided.slice(-2);
  const silentUntil = a && b && a.status === "ignored" && b.status === "ignored" ? plus(b.at, 24 * 7) : null;
  if (silentUntil) quiet = later(quiet, silentUntil);

  const declines = past.filter((p) => p.status === "declined" && p.kind !== "two_declines");
  const asked = past.filter((p) => p.kind === "two_declines");
  const twice = <K extends "activity" | "start">(key: K) =>
    declines.map((p) => p[key]).find((v, i, all) => v !== null && all.indexOf(v) !== i && !asked.some((q) => q[key] === v)) ?? null;
  const activity = twice("activity");
  const start = activity ? null : twice("start");

  // Once only: a proposal already shown again never comes back a third time.
  const notNow = past.filter((p) => p.status === "later" && !p.repeatOf && !past.some((q) => q.repeatOf === p.id)).at(-1);
  return {
    quietUntil: quiet && quiet > now ? quiet : null,
    silent: silentUntil !== null && silentUntil > now,
    lessOf: [...lessOf],
    askWhy: activity || start ? { activity, start } : null,
    again: notNow ? { id: notNow.id, from: plus(notNow.answeredAt ?? notNow.at, 3) } : null,
  };
}

/** Actions that drop back to "ask first": two automatic actions of the same kind that she undid. */
export function dropsToAsk(log: Pick<AgentAction, "action" | "origin" | "outcome">[]): DelegateAction[] {
  const undone = log.filter((a) => a.origin === "standing" && a.outcome === "undone").map((a) => a.action);
  return [...new Set(undone.filter((x, i) => undone.indexOf(x) !== i))];
}
