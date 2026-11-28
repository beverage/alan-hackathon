// The companion's moment engine and memory weights (packs/move-together/companion.md, section 4): plain code decides
// whether there is a moment and which one, and how her yeses and noes move what she is offered. No model call here.
// moments() and the weights touch no database: the caller reads her rows (her moments and answers from the private
// store, through move-together-private.ts) and passes them in, so they stay pure functions of her data and the clock.
// Owner: the ai lane (cards/ai.md). Only the member's own routes (/api/members/[id]/...) may import it.
import type { Sql } from "@base/db";
import type { Member, MemoryLine, Moment, MomentKind } from "@base/shared";

/** Her incognito switch, from the member row (server data, not the private store). False when she is unknown. */
export async function readIncognito(sql: Sql, memberId: string): Promise<boolean> {
  const [m] = await sql<{ incognito: boolean }[]>`select incognito from member where id = ${memberId}`;
  return m?.incognito ?? false;
}

// ── Moments ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Quiet hours (*proposed*): the companion says nothing unprompted from 21:00 until 08:00. */
export const NIGHT_FROM = "21:00";
export const DAY_FROM = "08:00";

/** Moments that follow something she just did (a session, an answer), so they do not count against the budget of
 *  one unprompted message a day (*proposed*). Every other kind is the companion speaking first. */
export const FOLLOW_UPS: ReadonlySet<MomentKind> = new Set<MomentKind>(["afterwards", "ease_off"]);

/** What moments() needs to know about her: who she is, whether incognito is on, the moments plain code's triggers
 *  have produced for her (answered or not), and the ids of the moments she has answered, from the private store. */
export type CompanionMember = Pick<Member, "id" | "incognito"> & {
  due: readonly Moment[];
  answered: readonly string[];
};

/** True from NIGHT_FROM until DAY_FROM. `now` is wall clock, "YYYY-MM-DDTHH:mm:ss". */
export function isNight(now: string): boolean {
  const hhmm = now.slice(11, 16);
  return hhmm >= NIGHT_FROM || hhmm < DAY_FROM;
}

/** At most one moment: none at night, none in incognito. Otherwise the latest of her moments that has come by `now`
 *  on the same day, so stepping the demo clock is what makes the companion speak; none once she has answered it
 *  (a newer moment replaces an older one, an answered one does not bring the older back). The budget: of the day's
 *  unprompted moments only the first ever shows; follow-ups always may. Nothing carries over from an earlier day,
 *  and another member's moments are ignored. */
export function moments(member: CompanionMember, now: string): Moment | null {
  if (member.incognito || isNight(now)) return null;
  const today = now.slice(0, 10);
  const come = member.due
    .filter((m) => m.memberId === member.id && m.at <= now && m.at.slice(0, 10) === today)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const first = come.find((m) => !FOLLOW_UPS.has(m.kind));
  const allowed = come.filter((m) => m === first || FOLLOW_UPS.has(m.kind));
  const latest = allowed.at(-1);
  return latest && !member.answered.includes(latest.id) ? latest : null;
}

// ── Memory weights ───────────────────────────────────────────────────────────────────────────────────────────────

/** What moves a weight (companion.md, section 4: accepting, declining, attending and not showing up). */
export type MemoryEventKind = "accepted" | "declined" | "attended" | "no_show";
export type MemoryEvent = { kind: MemoryEventKind; activity: string; start: string; friendId: string | null };
export type WeightKind = Exclude<MemoryLine["kind"], "answer">;
/** One weight per activity, per hour ("12" for 12:30) and per friend id, each from -1 to 1. Missing means 0. */
export type Weights = Record<WeightKind, Readonly<Record<string, number>>>;

/** How far one event moves each of its three weights (*proposed*). A no-show moves little: no reproach. */
export const WEIGHT_STEP: Record<MemoryEventKind, number> = { accepted: 0.2, attended: 0.3, declined: -0.3, no_show: -0.1 };

export const NO_WEIGHTS: Weights = { activity: {}, hour: {}, friend: {} };

/** Her answer to a proposal as a memory event: a yes accepts, "not this one" declines. "Not now" and the rest move
 *  nothing: the same proposal may come back. */
export function choiceEvent(choice: string): "accepted" | "declined" | null {
  return choice === "yes" ? "accepted" : choice === "not_this_one" ? "declined" : null;
}

const clamp = (w: number) => Math.round(Math.min(1, Math.max(-1, w)) * 100) / 100;
const hourOf = (start: string) => start.slice(0, 2);

/** The weights after one event, as a new object: its activity, its hour and its friend (if any) move by the step. */
export function weigh(weights: Weights, e: MemoryEvent): Weights {
  const step = WEIGHT_STEP[e.kind];
  const move = (table: Readonly<Record<string, number>>, key: string) => ({ ...table, [key]: clamp((table[key] ?? 0) + step) });
  return {
    activity: move(weights.activity, e.activity),
    hour: move(weights.hour, hourOf(e.start)),
    friend: e.friendId ? move(weights.friend, e.friendId) : weights.friend,
  };
}

/** Her weights from her history, oldest first. */
export function weightsFrom(events: readonly MemoryEvent[]): Weights {
  return events.reduce(weigh, NO_WEIGHTS);
}

/** How much she is likely to want an option, from -3 to 3: the sum of its three weights. Plain code orders and
 *  trims the candidates with it before rankSessions sees them. */
export function preference(weights: Weights, o: { activity: string; start: string; friendId: string | null }): number {
  const w = (weights.activity[o.activity] ?? 0) + (weights.hour[hourOf(o.start)] ?? 0) + (o.friendId ? (weights.friend[o.friendId] ?? 0) : 0);
  return Math.round(w * 100) / 100;
}
