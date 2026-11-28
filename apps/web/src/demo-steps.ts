// Desk and projector controls advance to the times when presenters act or a follow-up is due.
// Each step has a hint for the people on stage: who does what on which phone before the next press. Marc's phone is
// an emulator with no camera, so he never taps: he stays on his Check in screen and the others scan his code.
// shortcut: the hints follow packs/move-together/demo-script.md by hand; move them into the pack with the steps.
export const START_HINT = "Marc: open Check in and leave your QR up for the whole demo. Then press Next step.";
export const steps = [
  ["2026-12-02T12:25:00", "Slow start", "Sophie: open the companion (orange dot) and say Yes to Pilates with Marc."],
  ["2026-12-02T12:30:00", "Check in with Marc", "Sophie: Check in, Scan your friend's code, scan Marc's QR. Marc: nothing, keep the QR up."],
  ["2026-12-02T13:45:00", "After Pilates", "Sophie: open the companion and say how it went: loved it, back a bit stiff."],
  ["2026-12-02T13:50:00", "Gentler session", "Sophie: say Yes to the gentler swap (Thursday's swim for Friday's Pilates with Léa)."],
  ["2026-12-03T09:00:00", "Saturday walk invitation", "Sophie: say Yes to Léa's Saturday walk."],
  ["2026-12-04T17:00:00", "Check in with Léa", "Léa: open Check in. Sophie: scan Léa's QR."],
  ["2026-12-05T10:00:00", "Check in to the walk", "Léa: open Check in. Sophie: scan Léa's QR again, for the walk."],
  ["2026-12-05T10:45:00", "Weekly target", "Nobody acts. Sophie's companion says her week is done."],
  ["2026-12-07T09:00:00", "Léa pauses", "Léa: open Profile and pause this week."],
  ["2026-12-08T09:00:00", "Standing offer", "Sophie: say Yes to Wednesday Pilates with Marc every week."],
  ["2026-12-08T12:30:00", "Standing booking", "Nobody acts. The companion books Wednesday's Pilates on its own."],
  ["2026-12-09T12:30:00", "Check in with Marc", "Sophie: Check in, scan Marc's QR. Marc: nothing, keep the QR up."],
  ["2026-12-14T09:00:00", "Welcome back", "Sophie: say Yes to Friday's Pilates with Léa. Léa: open Home, it says Sophie is joining."],
].map(([at, title, hint]) => ({ at, title, hint, label: `${at.slice(5, 16).replace("T", " ")} · ${title}` }));

export const plus = (wall: string, minutes: number) => new Date(Date.parse(`${wall}Z`) + minutes * 60_000).toISOString().slice(0, 19);

/** The step the clock is on: the last one it has reached, or null before the first. */
export const currentStep = (clock: string) => steps.findLast((s) => s.at <= clock) ?? null;

/** The first step after the clock, or null when the demo is past its last step. */
export const nextStep = (clock: string) => steps.find((s) => s.at > clock) ?? null;

/** "2026-12-02T12:25:00" → "Wednesday 2 December · 12:25". Wall clock, so read it as UTC to keep it unshifted. */
export const dayTime = (wall: string) =>
  `${new Date(`${wall}Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} · ${wall.slice(11, 16)}`;
