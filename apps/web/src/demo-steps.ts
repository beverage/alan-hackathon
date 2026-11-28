// Desk and projector controls advance to the times when presenters act or a follow-up is due.
export const steps = [
  ["2026-12-02T12:25:00", "Slow start"],
  ["2026-12-02T12:30:00", "Check in with Marc"],
  ["2026-12-02T13:45:00", "After Pilates"],
  ["2026-12-02T13:50:00", "Gentler session"],
  ["2026-12-03T09:00:00", "Saturday walk invitation"],
  ["2026-12-04T17:00:00", "Check in with Léa"],
  ["2026-12-05T10:00:00", "Check in to the walk"],
  ["2026-12-05T10:45:00", "Weekly target"],
  ["2026-12-07T09:00:00", "Léa pauses"],
  ["2026-12-08T09:00:00", "Standing offer"],
  ["2026-12-08T12:30:00", "Standing booking"],
  ["2026-12-09T12:30:00", "Check in with Marc"],
  ["2026-12-14T09:00:00", "Welcome back"],
].map(([at, title]) => ({ at, label: `${at.slice(5, 16).replace("T", " ")} · ${title}` }));

export const plus = (wall: string, minutes: number) => new Date(Date.parse(`${wall}Z`) + minutes * 60_000).toISOString().slice(0, 19);

/** The first step after the clock, or null when the demo is past its last step. */
export const nextStep = (clock: string) => steps.find((s) => s.at > clock) ?? null;

/** "2026-12-02T12:25:00" → "Wednesday 2 December · 12:25". Wall clock, so read it as UTC to keep it unshifted. */
export const dayTime = (wall: string) =>
  `${new Date(`${wall}Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} · ${wall.slice(11, 16)}`;
