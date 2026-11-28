import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MOOD_MOTION, SAY_HOP, type MotionStep, type Pose } from "../src/lib/mascot-motion.ts";

const REST: Required<Pose> = { bob: 0, tilt: 0, sx: 1, sy: 1 };
/** Plays a loop's steps from rest and returns every pose it passes through. */
function play(steps: MotionStep[]): Required<Pose>[] {
  let pose = { ...REST };
  const seen = [pose];
  for (const s of steps) if (!("pause" in s)) seen.push((pose = { ...pose, ...s.to }));
  return seen;
}
const loops = Object.entries(MOOD_MOTION).filter(([, s]) => s) as [string, MotionStep[]][];

describe("mascot motion", () => {
  it("every look has its loop, and calm only breathes", () => {
    expect(loops.map(([m]) => m).sort()).toEqual(["calm", "happy", "idle", "resting", "sporty", "tired"]);
    for (const p of play(MOOD_MOTION.calm!)) {
      expect(p.bob).toBe(0);
      expect(p.tilt).toBe(0);
      expect(Math.abs(p.sy - 1)).toBeLessThan(0.025);
    }
  });
  it("stays within its bounds and every loop ends back at rest", () => {
    for (const [, steps] of [...loops, ["hop", SAY_HOP] as [string, MotionStep[]]]) {
      const seen = play(steps);
      for (const p of seen) {
        expect(Math.abs(p.bob)).toBeLessThanOrEqual(0.3);
        expect(Math.abs(p.tilt)).toBeLessThanOrEqual(10);
        expect(Math.abs(p.sx - 1)).toBeLessThanOrEqual(0.16);
        expect(Math.abs(p.sy - 1)).toBeLessThanOrEqual(0.16);
      }
      expect(seen.at(-1)).toEqual(REST);
    }
  });
});

describe("sporty", () => {
  it("runs five steps, then stands and catches its breath", () => {
    const steps = MOOD_MOTION.sporty!;
    const hops = steps.filter((s) => !("pause" in s) && (s.to.bob ?? 0) < 0).length;
    expect(hops).toBe(5);
    const rest = steps.slice(steps.findLastIndex((s) => !("pause" in s) && s.to.bob !== undefined) + 1);
    expect(rest.reduce((ms, s) => ms + ("pause" in s ? s.pause : s.ms), 0)).toBeGreaterThanOrEqual(1500);
  });
});

describe("sounds", () => {
  for (const [name, max] of [["scan", 1.5], ["fanfare", 1.3]] as const) {
    it(`${name}.wav is a short wav that ships with the app`, () => {
      const wav = readFileSync(fileURLToPath(new URL(`../assets/sounds/${name}.wav`, import.meta.url)));
      expect(wav.subarray(0, 4).toString()).toBe("RIFF");
      expect(wav.subarray(8, 12).toString()).toBe("WAVE");
      expect(wav.readUInt32LE(24)).toBe(44100);
      expect((wav.length - 44) / wav.readUInt32LE(28)).toBeLessThan(max);
    });
  }
});
