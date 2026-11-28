// The companion's moment engine and memory weights (packs/move-together/companion.md, sections 4 and 12): plain code
// decides whether there is a moment and which one, how it backs off, and how her yeses and noes move what she is
// offered. No model call here. moments() and the weights touch no database: the caller reads her rows (her moments
// and answers from the private store, through move-together-private.ts) and passes them in, so they stay pure
// functions of her data and the clock. Owner: the ai lane (cards/ai.md). Only the member's own routes may import it.
import type { Sql } from "@base/db";
import type { Answer, Member, MemoryLine, Moment, MomentKind } from "@base/shared";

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
 *  one unprompted message a day and still come while she is easing off (*proposed*). Every other kind is the
 *  companion speaking first. */
export const FOLLOW_UPS: ReadonlySet<MomentKind> = new Set<MomentKind>(["afterwards", "ease_off"]);

/** Backing off (companion.md, section 12). */
export const NOT_NOW_BACK_AFTER_HOURS = 3;
export const UNWELL_QUIET_DAYS = 2;
export const IGNORED_QUIET_DAYS = 7;

export type HerAnswer = Pick<Answer, "momentId" | "choice" | "feeling" | "at">;

/** What moments() needs to know about her: who she is, whether incognito is on, the moments plain code's triggers
 *  have produced for her, and every answer she gave, from the private store. `answers: null` means there is no
 *  private store (a stub run): her history is unknown, so nothing counts as ignored. */
export type CompanionMember = Pick<Member, "id" | "incognito"> & {
  due: readonly Moment[];
  answers: readonly HerAnswer[] | null;
};

/** True from NIGHT_FROM until DAY_FROM. `now` is wall clock, "YYYY-MM-DDTHH:mm:ss". */
export function isNight(now: string): boolean {
  const hhmm = now.slice(11, 16);
  return hhmm >= NIGHT_FROM || hhmm < DAY_FROM;
}

/** Wall clock plus some hours, still wall clock (no time zone: the arithmetic is done as if in UTC). */
export function addHours(wall: string, hours: number): string {
  return new Date(Date.parse(`${wall}Z`) + hours * 3_600_000).toISOString().slice(0, 19);
}

const day = (wall: string) => wall.slice(0, 10);
const unprompted = (m: Moment) => !FOLLOW_UPS.has(m.kind);
const isUnwell = (a: HerAnswer) => a.choice === "not_feeling_well" || (a.feeling !== null && a.feeling <= 4);

type Replay = { shown: Moment[]; silentUntil: string; unwellUntil: string };

/** Replays her moments and answers up to `now`, in time order, and tells which moments were shown. A moment is shown
 *  at its own time unless: it came at night; she is silent after two ignored proposals; it is unprompted while she
 *  eases off; she said "not this one" earlier that day; or it is unprompted and the day's one has already come.
 *  A shown proposal (a moment whose yes acts) that a newer shown moment replaces before she answered was ignored. */
function replay(member: CompanionMember, now: string): Replay {
  const mine = member.due.filter((m) => m.memberId === member.id && m.at <= now);
  const ids = new Set(mine.map((m) => m.id));
  const answers = (member.answers ?? []).filter((a) => ids.has(a.momentId) && a.at <= now);
  type Event = { at: string; m?: Moment; a?: HerAnswer };
  const events: Event[] = [...mine.map((m) => ({ at: m.at, m })), ...answers.map((a) => ({ at: a.at, a }))];
  // in time order; at the same time the moment comes before an answer to it
  events.sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : x.m ? -1 : y.m ? 1 : 0));

  const r: Replay = { shown: [], silentUntil: "", unwellUntil: "" };
  const answered = new Set<string>();
  let declinedOn = "";
  let budgetDay = "";
  let pending: Moment | null = null; // the last shown proposal
  let ignored = 0; // proposals ignored in a row
  for (const e of events) {
    if (e.a) {
      answered.add(e.a.momentId);
      ignored = 0;
      if (e.a.choice === "not_this_one") declinedOn = day(e.a.at);
      if (isUnwell(e.a)) r.unwellUntil = addHours(e.a.at, 24 * UNWELL_QUIET_DAYS);
      continue;
    }
    const m = e.m!;
    const blocked =
      isNight(m.at) || m.at < r.silentUntil || declinedOn === day(m.at) ||
      (unprompted(m) && (m.at < r.unwellUntil || budgetDay === day(m.at)));
    if (blocked) continue;
    if (member.answers && pending && !answered.has(pending.id) && ++ignored >= 2) {
      r.silentUntil = addHours(m.at, 24 * IGNORED_QUIET_DAYS);
      ignored = 0;
      pending = null;
      continue; // this one is the first the silence keeps back
    }
    r.shown.push(m);
    if (unprompted(m)) budgetDay = day(m.at);
    pending = m.action !== null ? m : null;
  }
  return r;
}

/** At most one moment: none at night, none in incognito. Otherwise the latest moment shown today, so stepping the
 *  demo clock is what makes the companion speak, and only while she has not answered it. One unprompted a day;
 *  follow-ups still come. Backing off, as companion.md section 12 has it: after "not this one", nothing new before
 *  the next day; after "not now", the same moment may come back once, not before three hours; after "not feeling
 *  well" or a feeling of 4 or lower, only follow-ups for two days; after two ignored proposals in a row, silent for
 *  seven days. Nothing carries over from an earlier day, and another member's moments are ignored. */
export function moments(member: CompanionMember, now: string): Moment | null {
  if (member.incognito || isNight(now)) return null;
  const r = replay(member, now);
  if (now < r.silentUntil) return null;
  const latest = r.shown.filter((m) => day(m.at) === day(now)).at(-1);
  if (!latest || (unprompted(latest) && now < r.unwellUntil)) return null;
  const hers = (member.answers ?? []).filter((a) => a.momentId === latest.id && a.at <= now);
  if (hers.length === 0) return latest;
  const [only] = hers;
  const backOnce = hers.length === 1 && only!.choice === "not_now" && now >= addHours(only!.at, NOT_NOW_BACK_AFTER_HOURS);
  return backOnce ? latest : null;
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
