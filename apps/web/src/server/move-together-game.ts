// The game's plain code (cards/game.md): Berries, and later streaks and shouldNotify. Pure functions, no database.
import type { BookingCreated, LedgerEntry, PairStreak } from "@base/shared";
import { say } from "./move-together-words.ts";

type BerriesQuote = BookingCreated["expected"];
export type FriendThere = { name: string; multiplier: number };

/** One member's Berries for one session (docs/decisions/2026-11-28-1212-…): 10 alone, or 10 × the highest pair
 *  multiplier among her friends there, with no extra 10; nothing beyond the week's dose. */
export function quote(friends: FriendThere[], beyondDose = false): BerriesQuote {
  if (beyondDose) return { base: 10, multiplier: 1, amount: 0, formula: say("beyondDose") };
  const best = friends.reduce<FriendThere | null>((b, f) => (b && b.multiplier >= f.multiplier ? b : f), null);
  if (!best) return { base: 10, multiplier: 1, amount: 10, formula: say("berriesAlone") };
  return {
    base: 10,
    multiplier: best.multiplier,
    amount: Math.round(10 * best.multiplier),
    formula: say("berriesWithFriend", { multiplier: best.multiplier.toFixed(1), friend: best.name }),
  };
}

/** Monday and Sunday of the week a day falls in. */
export function weekOf(day: string): { monday: string; sunday: string } {
  const d = new Date(`${day}T00:00:00Z`);
  const monday = new Date(d.getTime() - ((d.getUTCDay() + 6) % 7) * 86_400_000);
  const sunday = new Date(monday.getTime() + 6 * 86_400_000);
  return { monday: monday.toISOString().slice(0, 10), sunday: sunday.toISOString().slice(0, 10) };
}

/** What shouldNotify needs to know about one friend, for one booking. */
export type InviteFacts = {
  /** The booker has sharing on and isn't in incognito. */
  bookerShares: boolean;
  /** She's already booked on that session. */
  alreadyBooked: boolean;
  /** The session falls on one of her plan's rest days. */
  restDay: boolean;
  /** Her care level is ease_off (companion.md, section 5). */
  easeOff: boolean;
  /** Invitations she has had today. */
  invitedToday: number;
  /** She answered "Not this week" to this activity this week. */
  declinedThisWeek: boolean;
  /** She paused the week the session falls in. */
  pausedWeek: boolean;
};

/** Spec 3, check 4: whether a friend's booking becomes an invitation for her. A booking is the only trigger. At most
 *  one open card at a time is a display rule (Home shows the oldest; a newer one waits), not a reason to drop one. */
export const shouldNotify = (f: InviteFacts): boolean =>
  f.bookerShares && !f.alreadyBooked && !f.restDay && !f.easeOff && f.invitedToday < 1 && !f.declinedThisWeek && !f.pausedWeek;

/** What earned Berries: a session (alone or with friends there) or an answer to the companion. */
export type RewardEvent = { kind: "session"; friends: FriendThere[]; beyondDose: boolean } | { kind: "answer" };

/** companion.md, section 6, and spec 4, check 3: one ledger entry's worth. An answer pays a flat 2 whatever it says;
 *  a session pays quote()'s amount, and its kind says whether friends were there. */
export function rewardFor(e: RewardEvent): BerriesQuote & { kind: LedgerEntry["kind"] } {
  if (e.kind === "answer") return { kind: "answer", base: 2, multiplier: 1, amount: 2, formula: say("berriesAnswer") };
  return { kind: e.friends.length > 0 ? "together" : "session", ...quote(e.friends, e.beyondDose) };
}

/** Spec 4, check 4: a session pays the multiplier the pair had at the start of the week, and the first session
 *  together in a week adds 0.1 for the following week, up to 2.0. */
export const multiplierNextWeek = (startOfWeek: number, metThisWeek: boolean): number =>
  metThisWeek ? Math.min(2, Math.round((startOfWeek + 0.1) * 10) / 10) : startOfWeek;

/** Spec 4, checks 4 and 5: a pair's streak at the start of `week` (a Monday), from the Mondays of the weeks they met.
 *  Each week met adds 0.1 to the multiplier, from 1.0 up to 2.0; meeting twice in a week counts once. A week they
 *  didn't meet leaves them paused and costs nothing. Only whether they met counts: no reason is ever read. */
export function advanceStreaks(weeksMet: string[], week: string): Omit<PairStreak, "a" | "b"> {
  const before = [...new Set(weeksMet.map((d) => weekOf(d).monday))].filter((m) => m < week).sort();
  const lastWeekMet = before.at(-1) ?? null;
  const lastWeek = weekOf(new Date(new Date(`${week}T12:00:00Z`).getTime() - 7 * 86_400_000).toISOString().slice(0, 10)).monday;
  return {
    weeks: before.length,
    multiplier: Math.min(2, Math.round((1 + 0.1 * before.length) * 10) / 10),
    paused: lastWeekMet !== null && lastWeekMet !== lastWeek,
    lastWeekMet,
  };
}
