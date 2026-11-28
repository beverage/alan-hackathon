// The impact page's baseline: steps a day and the share of people in a low week, over the usable pool, for the twelve
// weeks before the demo week (thryve-plan.md: the pool, the low week, the 364-day shift). It writes totals only into
// fixtures/impact.json; no user id and no single person's number leaves this script.
// Run it where the raw files are:  node packs/move-together/impact-baseline.ts data/thryve
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const DAY = 86_400_000;
const SHIFT_DAYS = 364;
const FIRST_WEEK = "2025-09-08";
const WEEKS = 12;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

/** One person's steps: dataset day → steps. */
export type Steps = Map<string, number>;

// shortcut: no escaped quotes and no line breaks inside a cell, swap in a CSV library if the files have them
export function parseCsv(text: string, columns: string[]): Record<string, string>[] {
  const [head = [], ...body] = text.trim().split(/\r?\n/).map((line) => {
    const cells = [""];
    let quoted = false;
    for (const ch of line) {
      if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) cells.push("");
      else cells[cells.length - 1] += ch;
    }
    return cells;
  });
  const missing = columns.filter((c) => !head.includes(c));
  if (missing.length) throw new Error(`Missing column ${missing.join(", ")}; the file has ${head.join(", ")}`);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

/** Mean steps a day in the week starting `monday`, or null under six days (the plan's rule for a countable week). */
function weekMean(steps: Steps, monday: number): number | null {
  const days = [0, 1, 2, 3, 4, 5, 6].map((d) => steps.get(iso(monday + d * DAY))).filter((x) => x !== undefined);
  return days.length >= 6 ? mean(days) : null;
}

/** A low week: under 70% of the mean of the previous four countable weeks, at least three of them present. */
export function poolWeeks(pool: Steps[], firstWeek = FIRST_WEEK, weeks = WEEKS) {
  return Array.from({ length: weeks }, (_, i) => {
    const monday = Date.parse(firstWeek) + i * 7 * DAY;
    const means: number[] = [];
    let low = 0;
    let judged = 0;
    for (const steps of pool) {
      const now = weekMean(steps, monday);
      if (now === null) continue;
      means.push(now);
      const before = [1, 2, 3, 4].map((k) => weekMean(steps, monday - k * 7 * DAY)).filter((x) => x !== null);
      if (before.length < 3) continue;
      judged++;
      if (now < 0.7 * mean(before)) low++;
    }
    return {
      week: iso(monday + SHIFT_DAYS * DAY),
      steps: means.length ? Math.round(mean(means)) : 0,
      lowWeekShare: judged ? Math.round((low / judged) * 1000) / 1000 : 0,
    };
  });
}

async function main(root: string) {
  const users = parseCsv(await readFile(join(root, "users.csv"), "utf8"), ["daily_file", "epoch_data_types", "first_day", "last_day"]).filter(
    (u) => /\b3000\b/.test(u.epoch_data_types!) && u.first_day! <= "2025-09-01" && u.last_day! >= "2025-12-07",
  );
  const pool: Steps[] = [];
  for (const u of users) {
    const steps: Steps = new Map();
    for (const r of parseCsv(await readFile(join(root, u.daily_file!), "utf8"), ["data_type_id", "day", "value"]))
      if (r.data_type_id === "1000") steps.set(r.day!.slice(0, 10), Number(r.value));
    pool.push(steps);
  }
  const path = fileURLToPath(new URL("./fixtures/impact.json", import.meta.url));
  const impact = JSON.parse(await readFile(path, "utf8"));
  impact.baseline = {
    source: `Thryve hackathon dataset, synthetic: totals over the ${pool.length} people of the usable pool`,
    fromDataset: true,
    users: pool.length,
    weeks: poolWeeks(pool),
  };
  await writeFile(path, JSON.stringify(impact, null, 2) + "\n");
  console.log(`Wrote ${WEEKS} weeks over ${pool.length} people (thryve-plan.md expects 261) to ${path}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error("Expected the folder that holds users.csv");
  await main(process.argv[2]);
}
