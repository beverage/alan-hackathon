// The companion's moment engine (packs/move-together/companion.md, sections 4, 12 and 13): plain code decides whether
// there is a moment and which one. No model call here. moments() touches no database: the caller reads her moments,
// answers and memory from the private store (move-together-private.ts) and passes them in, so it stays a pure
// function of her data and the clock. Backing off is Alex's backOff() (move-together-backoff.ts), asked before each
// card; the memory weights are move-together-memory.ts, only read here. companionMember() and raiseWhy() are the only
// parts that touch the store, through the private module. Owner: the ai lane (cards/ai.md).
// Only the member's own routes may import it: it reaches the private store.
import type { Sql } from "@base/db";
import type { Answer, Member, Moment, MomentKind } from "@base/shared";
import { weekOf } from "./move-together-game.ts";
import { backOff, type Proposal } from "./move-together-backoff.ts";
import { KEEP_OUT, type Weights } from "./move-together-memory.ts";
import { dueMoments, herAnswers, recall, writeMoment } from "./move-together-private.ts";
import { momentLine, say } from "./move-together-words.ts";

/** Her incognito switch, from the member row (server data, not the private store). False when she is unknown. */
export async function readIncognito(sql: Sql, memberId: string): Promise<boolean> {
  const [m] = await sql<{ incognito: boolean }[]>`select incognito from member where id = ${memberId}`;
  return m?.incognito ?? false;
}

/** Quiet hours (*proposed*): the companion says nothing unprompted from 21:00 until 08:00. */
export const NIGHT_FROM = "21:00";
export const DAY_FROM = "08:00";

/** Moments that follow something she just did (a session, an answer, a second decline), so they do not count against
 *  the budget of one unprompted message a day and still come while backOff() holds new proposals back (*proposed*).
 *  Every other kind is the companion speaking first. */
export const FOLLOW_UPS: ReadonlySet<MomentKind> = new Set<MomentKind>(["afterwards", "ease_off", "two_declines", "dose_reached"]);

export type HerAnswer = Pick<Answer, "momentId" | "choice" | "feeling" | "at">;
/** A moment with the id of the friend it names, which memory's friend weights are keyed by. Never sent out. */
export type DueMoment = Moment & { friendId?: string | null; socialPaused?: boolean };

/** A swap can no longer free the original spot once that session has started. */
export function offerExpired(m: Moment, at: string): boolean {
  if (m.action !== "book" && m.action !== "swap_gentler") return false;
  return [m.session, m.replaces].some(s => s && `${s.date}T${s.start}:00` <= at);
}

/** What moments() needs to know about her: who she is, whether incognito is on, the moments plain code's triggers
 *  have produced for her, every answer she gave, and what the companion remembers (recall()'s weights), from the
 *  private store. `answers: null` means there is no private store (a stub run): her history is unknown, so nothing
 *  counts as answered or ignored. No `weights` means no memory yet, which keeps nothing out. */
export type CompanionMember = Pick<Member, "id" | "incognito"> & {
  due: readonly DueMoment[];
  answers: readonly HerAnswer[] | null;
  weights?: Weights | null;
  /** When incognito was on before (until null: still on). A card that came then was never shown to her. */
  incognitoSpans?: readonly IncognitoSpan[];
};
export type IncognitoSpan = { from: string; until: string | null };

/** Her incognito spans up to `until`, from the switch's log. */
export async function readIncognitoSpans(sql: Sql, memberId: string, until: string): Promise<IncognitoSpan[]> {
  return incognitoSpans(await sql<{ at: string; incognito: boolean }[]>`
    select at, incognito from incognito_switch where member_id = ${memberId} and at <= ${until} order by at`);
}

/** Spans from the switch's log, oldest first: each "on" opens one, the next "off" closes it. The log holds changes
 *  only (setSharing), so an "off" with nothing open means it was on from before the log began: a span from the start. */
export function incognitoSpans(rows: readonly { at: string; incognito: boolean }[]): IncognitoSpan[] {
  const spans: IncognitoSpan[] = [];
  for (const r of rows) {
    const open = spans.at(-1)?.until === null;
    if (r.incognito && !open) spans.push({ from: r.at, until: null });
    if (!r.incognito && open) spans.at(-1)!.until = r.at;
    if (!r.incognito && !open && spans.length === 0) spans.push({ from: "", until: r.at });
  }
  return spans;
}

const inSpan = (at: string, spans: readonly IncognitoSpan[] | undefined) =>
  (spans ?? []).some((s) => at >= s.from && (s.until === null || at < s.until));

/** True from NIGHT_FROM until DAY_FROM. `now` is wall clock, "YYYY-MM-DDTHH:mm:ss". */
export function isNight(now: string): boolean {
  const hhmm = now.slice(11, 16);
  return hhmm >= NIGHT_FROM || hhmm < DAY_FROM;
}

/** Memory's say over a moment (companion.md, section 13, "In moments()"): `friend_going` only for a friend at 0 or
 *  above and an hour above KEEP_OUT (−0.5). Other kinds, and a moment with no friend or no session, pass on that part. */
export function memoryLets(m: DueMoment, w: Weights | null | undefined): boolean {
  if (!w || m.kind !== "friend_going") return true;
  const friendOk = !m.friendId || (w.friend[m.friendId] ?? 0) >= 0;
  const hourOk = !m.session || (w.hour[m.session.start] ?? 0) > KEEP_OUT;
  return friendOk && hourOk;
}

const day = (wall: string) => wall.slice(0, 10);
const plusHours = (wall: string, hours: number) => new Date(Date.parse(`${wall}Z`) + hours * 3_600_000).toISOString().slice(0, 19);
const STATUS: Record<string, Proposal["status"]> = { yes: "accepted", not_this_one: "declined", not_now: "later" };

/** The history backOff() reads at `t`: each card she was shown, with her first answer by `t`. Any other answer
 *  ("loved it", "fine", a reason) counts as taken up. Unanswered once its day is over: a proposal (a card whose yes
 *  acts) was ignored, any other card expired. A second answer after "not now" is the card shown again (`repeatOf`),
 *  so it never comes back a third time. */
function history(shown: readonly DueMoment[], answers: readonly HerAnswer[] | null, t: string): Proposal[] {
  const out: Proposal[] = [];
  const declinedAt = (m: DueMoment) => (answers ?? []).find((a) => a.momentId === m.id && a.at <= t && a.choice === "not_this_one")?.at;
  const declines = shown.filter((m) => m.kind !== "two_declines" && m.session && declinedAt(m));
  for (const m of shown) {
    const hers = (answers ?? []).filter((a) => a.momentId === m.id && a.at <= t);
    const base = { kind: m.kind, activity: m.session?.activity ?? null, start: m.session?.start ?? null };
    // A why card counts as asked for its own subject, and for the other key only if every decline it asked about
    // shared it: Pilates twice at 12:30 covers 12:30 too, but 12:30 for Pilates and Walking doesn't cover Walking.
    const about = m.kind === "two_declines" && m.session ? whySubject(m) : null;
    if (about) {
      const key = about === "activity" ? "activity" : "start";
      const other = about === "activity" ? "start" : "activity";
      const covered = declines.filter((d) => declinedAt(d)! <= m.at && d.session![key] === m.session![key]);
      if (!covered.every((d) => d.session![other] === m.session![other])) base[other] = null;
    }
    const lapsed = answers !== null && day(m.at) < day(t);
    const [first, again] = hers;
    if (!first) {
      out.push({ ...base, id: m.id, at: m.at, status: lapsed ? (m.action ? "ignored" : "expired") : "open", choice: null, feeling: null, answeredAt: null });
      continue;
    }
    out.push({ ...base, id: m.id, at: m.at, status: STATUS[first.choice] ?? "accepted", choice: first.choice, feeling: first.feeling, answeredAt: first.at });
    if (first.choice === "not_now" && again) {
      out.push({
        ...base, id: `${m.id}#again`, at: plusHours(first.at, 3), repeatOf: m.id,
        status: STATUS[again.choice] ?? "accepted", choice: again.choice, feeling: again.feeling, answeredAt: again.at,
      });
    }
  }
  return out;
}

/** The cards she was shown by `now`, oldest first: each of her moments at its own time, unless it came at night or
 *  while she was in incognito, memory keeps it out, backOff() says she is silent, or it is unprompted and either the
 *  day's one has already come or backOff() holds new proposals back. */
function shownCards(member: CompanionMember, now: string): DueMoment[] {
  const mine = member.due
    .filter((m) => m.memberId === member.id && m.at <= now)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const shown: DueMoment[] = [];
  let budgetDay = "";
  let completedThrough = "";
  for (const m of mine) {
    if (m.socialPaused || offerExpired(m, m.at) || isNight(m.at) || inSpan(m.at, member.incognitoSpans) || !memoryLets(m, member.weights)) continue;
    if (m.kind === "dose_reached") completedThrough = weekOf(day(m.at)).sunday;
    if (m.action === "book" && day(m.at) <= completedThrough) continue;
    const held = backOff(history(shown, member.answers, m.at), m.at);
    const unprompted = !FOLLOW_UPS.has(m.kind);
    if (held.silent || (unprompted && (held.quietUntil !== null || budgetDay === day(m.at)))) continue;
    shown.push(m);
    if (unprompted) budgetDay = day(m.at);
  }
  return shown;
}

/** At most one moment: none at night, none in incognito, none while backOff() says she is silent. Otherwise the
 *  latest card shown today, and only while she has not answered it, or while "not now" lets it come back once.
 *  A card is shown at its own time unless it came at night, memory keeps it out, or it is unprompted and either the
 *  day's one has already come or backOff() holds new proposals back. Nothing carries over from an earlier day, and
 *  another member's moments are ignored. Memory is what she has at `now`. */
export function moments(member: CompanionMember, now: string): Moment | null {
  if (member.incognito || isNight(now)) return null;
  const shown = shownCards(member, now);
  const held = backOff(history(shown, member.answers, now), now);
  if (held.silent) return null;
  const today = shown.filter((m) => day(m.at) === day(now));
  const latest = today.at(-1);
  if (!latest) return null;
  const answered = (member.answers ?? []).some((a) => a.momentId === latest.id && a.at <= now);
  if (!answered) return offerExpired(latest, now) ? null : latest;
  // "Not now" comes back once, even when another card was shown and answered since: its time is what counts.
  const again = held.again && now >= held.again.from ? today.find((m) => m.id === held.again!.id) : undefined;
  return again && !offerExpired(again, now) ? again : null;
}

// ── Asking why, once (companion.md, section 12: two declines of the same activity or hour) ─────────────────────────

/** The three answers the card offers. "Bad time" and "not for me" move memory (eventFor); "not feeling well" eases off
 *  through backOff(). */
export const WHY_CHOICES = ["not_for_me", "bad_time", "not_feeling_well"] as const;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** What a why card asked about, from its id (`why-<member>-activity-…` or `why-<member>-hour-…`, set by whyCard). */
function whySubject(m: Pick<Moment, "id" | "memberId">): "activity" | "hour" | null {
  const prefix = `why-${m.memberId}-`;
  return m.id.startsWith(`${prefix}activity-`) ? "activity" : m.id.startsWith(`${prefix}hour-`) ? "hour" : null;
}

/** The two_declines card at `at`, when backOff() says to ask why: about the activity she passed on twice, or else the
 *  hour, carrying the session she declined last so her answer moves the right weight. Its id is the subject's, so she
 *  is asked once per activity or hour, whenever it is raised. Null when there is nothing to ask, in incognito, or with
 *  no history (a stub run). Plain code and fixed sentences: the model words nothing here. */
export function whyCard(member: CompanionMember, at: string): Moment | null {
  // Only when it can be shown at once: a card raised at night, in incognito or in silence would never be seen, and
  // as its id is fixed it could never be raised again. Left unraised, the next decline asks.
  if (member.incognito || member.answers === null || isNight(at) || inSpan(at, member.incognitoSpans)) return null;
  const answers = member.answers;
  const shown = shownCards(member, at);
  const held = backOff(history(shown, answers, at), at);
  const ask = held.askWhy;
  if (!ask || held.silent) return null;
  const declined = shown.filter((m) =>
    m.kind !== "two_declines" && m.session && answers.some((a) => a.momentId === m.id && a.at <= at && a.choice === "not_this_one"));
  const about = declined.filter((m) => (ask.activity ? m.session!.activity === ask.activity : m.session!.start === ask.start)).at(-1);
  if (!about?.session) return null;
  const subject = ask.activity ? `activity-${slug(ask.activity)}` : `hour-${slug(ask.start ?? "")}`;
  return {
    id: `why-${member.id}-${subject}`, memberId: member.id, kind: "two_declines", at,
    text: ask.activity ? momentLine("two_declines", { activity: ask.activity }) : say("whyHour", { start: ask.start ?? "" }),
    session: about.session, friendName: null, action: null, replaces: null,
    choices: WHY_CHOICES.map((id) => ({ id, label: say(`choice.${id}`) })),
    feeling: false, words: false,
  };
}

/** What moments() and whyCard() read about her at `at`, from her rows. */
export async function companionMember(sql: Sql, memberId: string, at: string): Promise<CompanionMember> {
  const [due, answers, incognito, memory, incognitoSpans] = await Promise.all([
    dueMoments(sql, memberId, at), herAnswers(sql, memberId, at), readIncognito(sql, memberId), recall(sql, memberId, at),
    readIncognitoSpans(sql, memberId, at),
  ]);
  return { id: memberId, incognito, due, answers, weights: memory.weights, incognitoSpans };
}

/** After she declines: writes the two_declines card if backOff() says to ask why. Once per subject (the store keeps
 *  the first). Returns the card, or null. */
export async function raiseWhy(sql: Sql, memberId: string, at: string): Promise<Moment | null> {
  const card = whyCard(await companionMember(sql, memberId, at), at);
  if (card) await writeMoment(sql, card);
  return card;
}
