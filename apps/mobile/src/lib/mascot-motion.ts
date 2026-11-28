// How the mascot moves in each look: small, slow, never eye-catching. A plain table so it can be read and tested
// without React Native; mascot.tsx turns it into Animated loops. Owner: screens.
export type MascotMood = "idle" | "sporty" | "tired" | "resting" | "happy" | "calm";

/** One step of a loop. `scale` is a factor, `bob` a share of the size (negative is up), `sway` degrees. */
export type MotionStep =
  | { prop: "scale" | "bob" | "sway"; to: number; ms: number; ease: "sine" | "up" | "down" | "bounce" }
  | { pause: number };

export const MOOD_MOTION: Record<MascotMood, MotionStep[] | null> = {
  // breathes slowly: grows a hair and back
  idle: [
    { prop: "scale", to: 1.03, ms: 1800, ease: "sine" },
    { prop: "scale", to: 1, ms: 1800, ease: "sine" },
  ],
  // two brisk little hops on the spot, then a rest
  sporty: [
    { prop: "bob", to: -0.07, ms: 140, ease: "up" },
    { prop: "bob", to: 0, ms: 180, ease: "down" },
    { prop: "bob", to: -0.07, ms: 140, ease: "up" },
    { prop: "bob", to: 0, ms: 180, ease: "down" },
    { pause: 1400 },
  ],
  // rocks slowly from side to side
  tired: [
    { prop: "sway", to: 3, ms: 1600, ease: "sine" },
    { prop: "sway", to: -3, ms: 3200, ease: "sine" },
    { prop: "sway", to: 0, ms: 1600, ease: "sine" },
  ],
  // a rare, calm breath
  resting: [
    { prop: "scale", to: 1.025, ms: 2600, ease: "sine" },
    { prop: "scale", to: 1, ms: 2600, ease: "sine" },
    { pause: 1600 },
  ],
  // one short happy jump, then a long rest
  happy: [
    { prop: "bob", to: -0.12, ms: 200, ease: "up" },
    { prop: "bob", to: 0, ms: 320, ease: "bounce" },
    { pause: 2600 },
  ],
  // the serious moment: still
  calm: null,
};

/** The soft hop while it has something to say, as <Toy> does. Not in `calm`, which stays still. */
export const SAY_HOP: MotionStep[] = [
  { prop: "bob", to: -0.12, ms: 220, ease: "up" },
  { prop: "bob", to: 0, ms: 260, ease: "bounce" },
  { pause: 1400 },
];
