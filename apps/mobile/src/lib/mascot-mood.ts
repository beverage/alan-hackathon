// Which look the mascot wears in the companion (Kyrylo, 28 Nov): by the moment it brings, and `calm` whenever the
// companion's answer carries the doctor line or says to ease off. Plain code, no model. Owner: screens.
import type { CareLevel, MomentKind } from "@base/shared";
import type { MascotMood } from "./mascot-motion.ts";

const BY_KIND: Partial<Record<MomentKind, MascotMood>> = {
  afterwards: "tired",
  dose_reached: "resting",
  welcome_back: "happy",
  slow_start: "sporty",
  friend_going: "sporty",
  week_at_risk: "sporty",
};

/** `level` is the care level of the companion's latest answer (or of the moment, before she answers). */
export function companionMood(kind: MomentKind | null | undefined, level: CareLevel | null | undefined): MascotMood {
  if (level === "see_doctor" || level === "ease_off") return "calm";
  return (kind && BY_KIND[kind]) || "idle";
}
