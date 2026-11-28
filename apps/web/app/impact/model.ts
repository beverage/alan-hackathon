import type { Impact } from "@base/shared";

/** The simulated lines, worked out from the baseline weeks and the stated assumptions: plain code, no made-up series.
 * The steps uplift grows evenly from nothing in the first week to its full size in the last. */
export function simulate({ baseline, assumptions: a }: Impact) {
  const last = baseline.weeks.length - 1;
  return baseline.weeks.map((w, i) => ({
    ...w,
    stepsWith: Math.round(w.steps * (1 + (a.stepsUpliftByLastWeek * i) / last)),
    lowWeekShareWith: w.lowWeekShare * (1 - a.lowWeeksCaught * a.caughtWeeksTurnedRound),
  }));
}
