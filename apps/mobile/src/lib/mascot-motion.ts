// How the mascot moves in each look. The pictures are PNGs, so it moves as a whole: a hop, a tilt, a squash and a
// stretch, from its feet. A plain table so it can be read, tuned and tested without React Native; mascot.tsx turns it
// into Animated loops. Owner: screens.
export type MascotMood = "idle" | "sporty" | "tired" | "resting" | "happy" | "calm";

/** What a step moves to. `bob` is a share of the size (negative is up), `tilt` degrees, `sx`/`sy` width and height factors. */
export type Pose = { bob?: number; tilt?: number; sx?: number; sy?: number };
export type MotionStep = { to: Pose; ms: number; ease: "sine" | "up" | "down" | "bounce" } | { pause: number };

const REST: Pose = { bob: 0, tilt: 0, sx: 1, sy: 1 };
const squash = (k: number): Pose => ({ sx: 1 + k, sy: 1 - k });

export const MOOD_MOTION: Record<MascotMood, MotionStep[] | null> = {
  // a breath you barely see, then tilts its head to one side now and then
  idle: [
    { to: { sx: 0.99, sy: 1.015 }, ms: 1100, ease: "sine" },
    { to: { sx: 1.005, sy: 0.995 }, ms: 1100, ease: "sine" },
    { to: { sx: 0.99, sy: 1.015 }, ms: 1100, ease: "sine" },
    { to: { sx: 1, sy: 1 }, ms: 900, ease: "sine" },
    { to: { tilt: 8 }, ms: 450, ease: "sine" },
    { pause: 700 },
    { to: { tilt: 0 }, ms: 450, ease: "sine" },
    { pause: 900 },
  ],
  // runs on the spot for six quick steps (leaning left, right, crouching as it lands), then stands catching its breath
  sporty: [
    ...stride(-6),
    ...stride(6),
    ...stride(-6),
    ...stride(6),
    ...stride(-6),
    ...stride(6),
    { to: { sx: 0.98, sy: 1.03 }, ms: 400, ease: "sine" },
    { to: { sx: 1, sy: 1 }, ms: 400, ease: "sine" },
    { to: { sx: 0.98, sy: 1.03 }, ms: 400, ease: "sine" },
    { to: { sx: 1, sy: 1 }, ms: 400, ease: "sine" },
    { pause: 400 },
  ],
  // breathes heavily with a slight squash, rocks from side to side and sinks a little
  tired: [
    { to: { ...squash(0.02), bob: 0.04, tilt: 7 }, ms: 950, ease: "sine" },
    { to: { sx: 0.995, sy: 1.01, bob: 0, tilt: 0 }, ms: 800, ease: "sine" },
    { to: { ...squash(0.02), bob: 0.04, tilt: -7 }, ms: 950, ease: "sine" },
    { to: { sx: 0.995, sy: 1.01, bob: 0, tilt: 0 }, ms: 800, ease: "sine" },
    { to: REST, ms: 300, ease: "sine" },
  ],
  // a slow, deep breath; the "z"s above its head are drawn by mascot.tsx
  resting: [
    { to: { sx: 1.05, sy: 1.07 }, ms: 2200, ease: "sine" },
    { to: { sx: 1, sy: 1 }, ms: 2600, ease: "sine" },
    { pause: 700 },
  ],
  // two high jumps in a row: crouch, stretch up, wobble in the air, land with a squash
  happy: [
    ...jump(),
    ...jump(),
    { pause: 1800 },
  ],
  // the serious moment: only a breath you barely see
  calm: [
    { to: { sx: 1.01, sy: 1.02 }, ms: 2600, ease: "sine" },
    { to: { sx: 1, sy: 1 }, ms: 2600, ease: "sine" },
  ],
};

/** One running step: crouch leaning to one side, hop, land upright. */
function stride(lean: number): MotionStep[] {
  return [
    { to: { ...squash(0.1), bob: 0, tilt: lean }, ms: 90, ease: "down" },
    { to: { sx: 0.94, sy: 1.08, bob: -0.14, tilt: lean / 2 }, ms: 150, ease: "up" },
    { to: { sx: 1, sy: 1, bob: 0, tilt: 0 }, ms: 130, ease: "down" },
  ];
}

function jump(): MotionStep[] {
  return [
    { to: squash(0.14), ms: 130, ease: "down" },
    { to: { sx: 0.88, sy: 1.16, bob: -0.3 }, ms: 230, ease: "up" },
    { to: { sx: 0.97, sy: 1.05, tilt: 9 }, ms: 120, ease: "sine" },
    { to: { tilt: -9 }, ms: 140, ease: "sine" },
    { to: { sx: 1, sy: 1, bob: 0, tilt: 0 }, ms: 200, ease: "down" },
    { to: squash(0.12), ms: 80, ease: "down" },
    { to: { sx: 1, sy: 1 }, ms: 150, ease: "up" },
  ];
}

/** While it has something to say: a perky hop with a wobble, then a rest. Layered on top of the look's own motion. */
export const SAY_HOP: MotionStep[] = [
  { to: squash(0.1), ms: 110, ease: "down" },
  { to: { sx: 0.94, sy: 1.08, bob: -0.18, tilt: 7 }, ms: 190, ease: "up" },
  { to: { tilt: -7 }, ms: 150, ease: "sine" },
  { to: { sx: 1, sy: 1, bob: 0, tilt: 0 }, ms: 190, ease: "down" },
  { to: squash(0.08), ms: 80, ease: "down" },
  { to: { sx: 1, sy: 1 }, ms: 120, ease: "up" },
  { pause: 1300 },
];

/** The "z"s that float up over its head and fade, in the resting look: when each starts in a loop, and how long. */
export const ZZZ = { count: 3, staggerMs: 900, riseMs: 2400, loopMs: 3600 };
