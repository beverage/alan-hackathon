// The moment engine (packs/move-together/companion.md, section 4). Plain code decides whether the companion speaks and
// with which moment; no model call here (wordMoment only words a moment, elsewhere). Pure: no database and no clock
// read. The caller passes the member, her moments of the day from the private store (move-together-private.ts) and
// now(). Only the member's own routes (app/api/members/[id]/...) may import this module: it handles her moments.
import type { Member, Moment, MomentKind } from "@base/shared";

/** Quiet hours, wall clock: nothing from 21:00 until 08:00 (companion.md, check 1; proposed hours). */
export const QUIET_FROM_HOUR = 21;
export const QUIET_UNTIL_HOUR = 8;

/** Moments that follow something she did (a session she went to, an answer she gave). They are not unprompted, so
 *  they don't count against the budget of one unprompted message a day (proposed). */
export const FOLLOW_UP_KINDS: readonly MomentKind[] = ["afterwards", "ease_off"];

/** One of her moments, and whether it is still open (not yet answered, dismissed or expired). */
export type DayMoment = { moment: Moment; open: boolean };

/** What moments() needs to know about her: who she is, whether she is in incognito, and her moments. */
export type CompanionMember = Pick<Member, "id" | "incognito"> & { moments: DayMoment[] };

/** True between 21:00 and 08:00. `now` is wall clock, `YYYY-MM-DDTHH:mm:ss`. */
export function isQuietHour(now: string): boolean {
  const hour = Number(now.slice(11, 13));
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
}

export const isUnprompted = (kind: MomentKind): boolean => !FOLLOW_UP_KINDS.includes(kind);

/**
 * At most one moment at `now`: none in incognito, none at night. Otherwise the latest of her open moments due today
 * (at or before `now`, same day), or null. Budget: only the first unprompted moment of the day may show, answered or
 * not; a later unprompted one that day stays silent. Moments for another member are ignored.
 */
export function moments(member: CompanionMember, now: string): Moment | null {
  if (member.incognito) return null;
  if (isQuietHour(now)) return null;
  const today = now.slice(0, 10);
  const due = member.moments
    .filter(({ moment: m }) => m.memberId === member.id && m.at <= now && m.at.slice(0, 10) === today)
    .sort((a, b) => (a.moment.at < b.moment.at ? -1 : a.moment.at > b.moment.at ? 1 : 0));
  const firstUnprompted = due.find(({ moment: m }) => isUnprompted(m.kind))?.moment.id;
  let latest: Moment | null = null;
  for (const { moment: m, open } of due) {
    if (!open) continue;
    if (isUnprompted(m.kind) && m.id !== firstUnprompted) continue;
    latest = m;
  }
  return latest;
}

type Form = Pick<Moment, "choices" | "feeling" | "words">;
const yesLater = [
  { id: "yes", label: "Yes" },
  { id: "not_this_one", label: "Not this one" },
  { id: "not_now", label: "Not now" },
];

/** The buttons and inputs of a card, by kind: plain code, so a moment row from the private store becomes a card.
 *  The kinds the fixtures use match `fixtures/moments.json`; the others are proposed. */
export const MOMENT_FORM: Record<MomentKind, Form> = {
  slow_start: { choices: yesLater, feeling: false, words: false },
  friend_going: { choices: yesLater, feeling: false, words: false },
  ease_off: { choices: yesLater, feeling: false, words: false },
  welcome_back: { choices: yesLater, feeling: false, words: false },
  week_at_risk: { choices: [{ id: "yes", label: "Yes" }, { id: "pause", label: "Pause the week" }, { id: "not_now", label: "Not now" }], feeling: false, words: false },
  tomorrow: { choices: [{ id: "still_on", label: "Still on" }, { id: "not_now", label: "Not this time" }], feeling: true, words: false },
  afterwards: { choices: [{ id: "loved_it", label: "Loved it" }, { id: "fine", label: "It was fine" }, { id: "not_for_me", label: "Not for me" }], feeling: false, words: true },
  two_declines: { choices: [{ id: "not_for_me", label: "Not for me" }, { id: "bad_time", label: "Bad time" }, { id: "not_feeling_well", label: "Not feeling well" }], feeling: false, words: false },
  dose_reached: { choices: [{ id: "ok", label: "OK" }], feeling: false, words: false },
  standing_offer: { choices: [{ id: "yes", label: "Yes, every week" }, { id: "not_now", label: "Not now" }], feeling: false, words: false },
};
