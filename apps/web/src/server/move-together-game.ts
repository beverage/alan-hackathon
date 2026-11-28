// The game's plain code (cards/game.md): Berries, and later streaks and shouldNotify. Pure functions, no database.
import type { BookingCreated } from "@base/shared";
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
