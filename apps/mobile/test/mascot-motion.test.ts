import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { MOOD_MOTION, SAY_HOP, type MotionStep } from "../src/lib/mascot-motion.ts";

const moves = (steps: MotionStep[]) => steps.filter((s) => "prop" in s) as Extract<MotionStep, { prop: string }>[];

describe("mascot motion", () => {
  it("calm stays still and every other look moves", () => {
    expect(MOOD_MOTION.calm).toBeNull();
    for (const mood of ["idle", "sporty", "tired", "resting", "happy"] as const) expect(MOOD_MOTION[mood]?.length).toBeGreaterThan(0);
  });
  it("movements are small and every loop returns to rest", () => {
    for (const steps of [...Object.values(MOOD_MOTION), SAY_HOP]) {
      if (!steps) continue;
      for (const s of moves(steps)) {
        if (s.prop === "scale") expect(Math.abs(s.to - 1)).toBeLessThanOrEqual(0.04);
        if (s.prop === "bob") expect(Math.abs(s.to)).toBeLessThanOrEqual(0.12);
        if (s.prop === "sway") expect(Math.abs(s.to)).toBeLessThanOrEqual(4);
      }
      const last = moves(steps).at(-1)!;
      expect(last.to).toBe(last.prop === "scale" ? 1 : 0);
    }
  });
});

describe("scan sound", () => {
  it("is a short wav that ships with the app", () => {
    const wav = readFileSync(fileURLToPath(new URL("../assets/sounds/scan.wav", import.meta.url)));
    expect(wav.subarray(0, 4).toString()).toBe("RIFF");
    expect(wav.subarray(8, 12).toString()).toBe("WAVE");
    const rate = wav.readUInt32LE(24), bytesPerSec = wav.readUInt32LE(28);
    expect(rate).toBe(44100);
    expect((wav.length - 44) / bytesPerSec).toBeLessThan(0.5);
  });
});
