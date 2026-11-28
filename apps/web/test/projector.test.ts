// Spec 6, check 5: what the club screen receives holds names, the session, streaks and Berries, and nothing about health.
import { describe, expect, it } from "vitest";
import { ProjectorCurrent } from "@base/shared";
import { demoSamples } from "../app/projector/demo.ts";
import { GET } from "../app/api/projector/current/route.ts";

const forbidden = /plan|pain|reason|flag|health|injur|symptom/i;
const keysOf = (v: unknown): string[] =>
  Array.isArray(v) ? v.flatMap(keysOf) : v && typeof v === "object" ? Object.entries(v).flatMap(([k, x]) => [k, ...keysOf(x)]) : [];

const load = async (): Promise<unknown> =>
  (await import("../../../packs/move-together/fixtures/projector.json", { with: { type: "json" } })).default;

describe("club screen data", () => {
  it("the fixture holds the session, the code, the link and names", async () => {
    const p = ProjectorCurrent.parse(await load());
    expect(p.session?.name).toBeTruthy();
    expect(p.session?.start).toBeTruthy();
    expect(p.code).toMatch(/^\d{6}$/);
    expect(p.link).toBeTruthy();
    expect(p.checkedIn.length).toBeGreaterThan(0);
    expect(p.checkedIn[0]?.name).toBeTruthy();
  });

  it("the route answers with the same shape", async () => {
    const res = await GET();
    const p = ProjectorCurrent.parse(await res.json());
    expect(p.session).not.toBeNull();
    expect(keysOf(p).some((k) => forbidden.test(k))).toBe(false);
  });

  it("the demo sample for 'together' holds names, streak and Berries", () => {
    const t = ProjectorCurrent.parse(demoSamples.together).together;
    expect(t?.names.length).toBeGreaterThanOrEqual(2);
    expect(t?.streakWeeks).toBeGreaterThan(0);
    expect(t?.berries).toBeGreaterThan(0);
  });

  it("fixture and every demo sample have no health key", async () => {
    const all: unknown[] = [await load(), ...Object.values(demoSamples)];
    for (const d of all) expect(keysOf(ProjectorCurrent.parse(d)).filter((k) => forbidden.test(k))).toEqual([]);
  });
});
