import type { Sql } from "@base/db";
import { weekOf } from "./move-together-game.ts";
import { walkingCalendar, walkingObservations } from "./move-together-private.ts";
import { trendQuestion } from "./wearable-check-in.ts";

const weekdays = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const counts = ["zero", "one", "two", "three", "four", "five", "six", "seven"];
const defaults = [0, 2, 4, 1, 3, 5, 6];
const example = "Try “What if I add three 20-minute walks next week?” You can also add “on Monday, Wednesday and Friday at 12:30”.";

// The full scenario must parse before we calculate its effect.
export function walkingRequest(words: string) {
  if (!/^(?:what if\b|if next week looks like this one,? what changes if\b)/.test(words) || !/\bwalk(?:s|ing)?\b/.test(words)) return null;
  if (/\b(?:hba1c|glucose|biomarkers?|blood|pulse|heart rate)\b/.test(words))
    return { help: "I can compare planned walking time and show past readings. These data cannot predict your individual lab result or resting heart rate." } as const;
  const match = words.match(/^(?:what if|if next week looks like this one,? what changes if) i (?:add|take|do) (\w+) (\d+)[ -]minute walks?(?: next week)?(?: on ([a-z ,]+?))?(?: at ((?:[01]?\d|2[0-3]):[0-5]\d))?(?: next week)?[?.!]?$/);
  if (!match) return { help: example } as const;
  const count = /^\d+$/.test(match[1]!) ? Number(match[1]) : counts.indexOf(match[1]!);
  const minutes = Number(match[2]);
  const days = match[3] ? match[3].split(/,\s*(?:and )?| and /).map(d => weekdays.indexOf(d.trim())) : defaults.slice(0, count);
  if (count < 1 || count > 7 || minutes < 1 || minutes > 120 || days.includes(-1) || new Set(days).size !== count || days.length !== count)
    return { help: "Choose 1–7 walks of 1–120 minutes, on a different day each. " + example } as const;
  const time = (match[4] ?? "12:30").padStart(5, "0");
  if (Number(time.slice(0, 2)) * 60 + Number(time.slice(3)) + minutes > 1440) return { help: "Choose a start time that lets the walk finish by midnight." } as const;
  return { days: days.sort((a, b) => a - b), time, minutes } as const;
}

const shift = (iso: string, minutes: number) => new Date(Date.parse(iso + "Z") + minutes * 60000).toISOString().slice(0, 19);

export async function walkingPreview(sql: Sql, member: string, at: string, plan: { days: number[]; time: string; minutes: number }) {
  const today = at.slice(0, 10);
  const { monday, sunday } = weekOf(shift(at, 7 * 1440).slice(0, 10));
  const [blocks, observations] = await Promise.all([
    walkingCalendar(sql, member, at, monday, sunday), walkingObservations(sql, member, today),
  ]);
  const lines = [`Week of ${monday}. If your usual routine repeats, completing these ${plan.days.length} extra walks would add ${plan.days.length * plan.minutes} minutes of walking.`];
  for (const day of plan.days) {
    const date = shift(monday + "T00:00:00", day * 1440).slice(0, 10);
    const starts = date + "T" + plan.time + ":00";
    const free = (s: string) => blocks.every(b => b.ends <= s || b.starts >= shift(s, plan.minutes));
    let status = "no recorded clash";
    if (!free(starts)) {
      const alternative = [30, 60, -30, -60].map(n => shift(starts, n))
        .find(s => s.startsWith(date) && shift(s, plan.minutes).startsWith(date) && free(s));
      status = alternative ? `calendar clash. ${alternative.slice(11, 16)} has no recorded clash` : "calendar clash";
    }
    lines.push(`${weekdays[day]} ${plan.time} · ${status}`);
  }
  const latest = observations.at(-1);
  const summary: string[] = [];
  if (latest) {
    for (const [key, unit] of [["steps", "steps/day"], ["sleep_minutes", "min asleep/night"], ["resting_hr_bpm", "bpm resting"]] as const) {
      const metric = latest.metrics[key];
      if (metric.mean_last_7_days !== null && metric.observed_days_last_7 > 0)
        summary.push(`${Math.round(metric.mean_last_7_days)} ${unit} (${metric.observed_days_last_7}/7 days)`);
    }
  }
  lines.push(summary.length ? `Recorded averages for the week ending ${latest!.day}: ${summary.join(", ")}.` : "No wearable averages available for comparison.");
  const check = trendQuestion(observations, today);
  if (check) lines.push(check);
  return lines.join("\n");
}

// Entirely invented observations for the fictional demo cast, independent of the wearable import.
const demoLabs = [
  { member: "sophie", date: "2026-10-05", value: 5.3 },
  { member: "sophie", date: "2026-11-16", value: 5.4 },
];

export function demoLabHistory(member: string, today: string) {
  const rows = demoLabs.filter(row => row.member === member && row.date <= today);
  if (!rows.length) return "No demo lab results are available for this profile.";
  const history = rows.map(row => `${row.date}: ${row.value.toFixed(1)}%`).join("\n");
  return "Fictional demo lab history · HbA1c\n" + history + "\nThese example readings cannot predict how a walking plan would affect your next result.";
}
