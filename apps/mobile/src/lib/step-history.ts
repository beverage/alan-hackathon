// A day uses the device clock. The seeded wearable timeline uses a different clock.
export type StepDays = Record<string, number>;
export function localDay(date: Date) {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
export function lastWeek(date: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(date);
    d.setDate(d.getDate() - 6 + i);
    return d;
  });
}
export function addSteps(days: StepDays, delta: number, date: Date): StepDays {
  const today = localDay(date);
  const cutoff = localDay(lastWeek(date)[0]!);
  return { ...Object.fromEntries(Object.entries(days).filter(([day]) => day >= cutoff && day <= today)),
    [today]: (days[today] ?? 0) + delta };
}
