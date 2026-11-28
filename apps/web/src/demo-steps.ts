// The demo's clock steps, shared by /desk and /projector.
// shortcut: the demo's steps are the times of the stub moments, in the fixture's order (companion.md section 8);
// give the pack its own steps file when the fixture goes.
import moments from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const steps = moments.map((m, i) => ({ at: m.moment.at, label: `${i + 1}. ${m.moment.at.slice(5, 16).replace("T", " ")} ${m.moment.memberId}` }));
export const plus = (wall: string, minutes: number) => new Date(Date.parse(`${wall}Z`) + minutes * 60_000).toISOString().slice(0, 19);

/** The first step after the clock, or null when the demo is past its last step. */
export const nextStep = (clock: string) => steps.find((s) => s.at > clock) ?? null;

/** "2026-12-02T12:25:00" → "Wednesday 2 December · 12:25". Wall clock, so read it as UTC to keep it unshifted. */
export const dayTime = (wall: string) =>
  `${new Date(`${wall}Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} · ${wall.slice(11, 16)}`;
