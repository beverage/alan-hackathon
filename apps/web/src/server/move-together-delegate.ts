// The companion as a delegate (packs/move-together/companion.md, section 12): the default mandate, and decide(), the
// plain-code check every action passes before act() does it. The model can only propose; nothing here asks it.
// act() itself (do it through the same server functions the manual routes use, then write one row in the private log)
// is the delegate's owner's to write; it must call decide() first, every time. Owner: Alex's lane (cards/game.md).
import type { CareLevel, DelegateAction, MandateEntry, MandateLevel, RefusalReason } from "@base/shared";

/** Starting levels. canRaise false: never "just do it", whatever she asks. contact_doctor cannot change at all. */
export const MANDATE_DEFAULTS: MandateEntry[] = (
  [
    ["propose", "auto", false],
    ["book", "ask", true],
    ["tell_friend", "auto", false],
    ["invite_friend", "ask", false],
    ["move_booking", "ask", true],
    ["release_spot", "ask", false],
    ["swap_gentler", "ask", false],
    ["pause_week", "ask", true],
    ["spend_berries", "ask", false],
    ["share_with_clinician", "ask", false],
    ["contact_doctor", "never", false],
  ] as const
).map(([action, level, canRaise]) => ({ action, level, canRaise, standing: null }));

const byDefault = (action: DelegateAction) => MANDATE_DEFAULTS.find((e) => e.action === action)!;

/** Whether this action may run at this level: auto only where it starts at auto or may be raised. contact_doctor is
 *  never. Plain code: the mandate route refuses anything else (check 2), and decide() never trusts a stored auto. */
export function canSet(action: DelegateAction, level: MandateLevel): boolean {
  if (action === "contact_doctor") return level === "never";
  const entry = byDefault(action);
  return level !== "auto" || entry.canRaise || entry.level === "auto";
}

/** Actions that put her in a session. */
const BOOKS: DelegateAction[] = ["book", "move_booking", "swap_gentler", "invite_friend"];
/** Actions that reach another person. */
const TELLS: DelegateAction[] = ["tell_friend", "invite_friend"];

export type DecideInput = {
  action: DelegateAction;
  /** proposal: she answered a card. said: she asked in her own words. standing: the companion acts on its own. */
  origin: "proposal" | "said" | "standing";
  /** She said yes to this action, on the card or in her words. */
  herYes: boolean;
  level: MandateLevel;
  care: CareLevel;
  incognito: boolean;
  sharing: boolean;
  /** For a booking: is the activity "suitable" in her approved plan, does it fit the dose left, is it gentler. */
  inPlan?: boolean;
  doseLeft?: number;
  gentler?: boolean;
  /** For a booking: false when the session clashes with one of her busy blocks (companion.md, section 13). */
  free?: boolean;
};

export type Decision = { outcome: "done" | "asked" | "refused"; reason: RefusalReason | null };

const refuse = (reason: RefusalReason): Decision => ({ outcome: "refused", reason });

/** The order of companion.md, section 12: the plan, the doctor boundary, her calendar, incognito and sharing, then the
 *  mandate. */
export function decide(i: DecideInput): Decision {
  if (i.action === "contact_doctor") return refuse("mandate_never");
  if (BOOKS.includes(i.action)) {
    if (i.inPlan === false) return refuse("outside_plan");
    if (i.action === "book" && (i.doseLeft ?? 1) <= 0) return refuse("beyond_dose");
    if (i.care === "see_doctor") return refuse("see_doctor");
    if (i.care === "ease_off" && i.action !== "invite_friend" && i.gentler === false) return refuse("not_gentler");
    if (i.free === false) return refuse("busy");
  }
  if (i.care === "see_doctor" && i.action === "propose") return refuse("see_doctor");
  if (TELLS.includes(i.action) && i.incognito) return refuse("incognito");
  if (TELLS.includes(i.action) && !i.sharing) return refuse("sharing_off");
  if (i.incognito && i.origin === "standing") return refuse("incognito");
  if (i.level === "never") return refuse("mandate_never");
  if (i.level === "auto" && canSet(i.action, "auto")) return { outcome: "done", reason: null };
  // "ask": only her own yes does it.
  return i.herYes ? { outcome: "done", reason: null } : { outcome: "asked", reason: null };
}
