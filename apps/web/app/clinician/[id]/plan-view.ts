import type { Plan } from "@base/shared";

/** The plan to show: a plan the clinician just approved here wins over whatever the next poll returns. */
export function pickPlan(approvedLocal: Plan | null, polled: Plan): Plan {
  return approvedLocal?.id === polled.id && polled.status !== "approved" ? approvedLocal : polled;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-10-29T09:10:00" -> "29 Oct" (wall clock, no time zone maths). */
export function shortDate(wall: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(wall);
  if (!m) return wall;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1] ?? ""}`;
}

const CLINICIANS: Record<string, string> = { claire: "Claire M., physio" };
export function clinicianName(id: string): string {
  return CLINICIANS[id] ?? id;
}

export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
}
