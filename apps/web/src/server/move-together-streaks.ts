// Pair streaks (spec 4, checks 4 and 5): pair_streak is derived from check_in, never typed in. A pair met in a week
// when both checked in to the same session with sharing on and not in incognito. saveStreaks() writes each pair's
// state at the start of a week with advanceStreaks(); the demo clock and the demo reset call it. Owner: game.
import { today } from "@base/core";
import type { Sql } from "@base/db";
import { advanceStreaks, weekOf } from "./move-together-game.ts";

/** Recomputes every friendship's streak as it stands at the start of `week` (default: this week). Safe to run again. */
export async function saveStreaks(sql: Sql, week = weekOf(today()).monday): Promise<void> {
  // A friendship the demo reset took away takes its streak with it.
  await sql`delete from pair_streak p where not exists (select 1 from friendship f where f.a = p.a and f.b = p.b)`;
  const pairs = await sql<{ a: string; b: string }[]>`select a, b from friendship`;
  const met = await sql<{ a: string; b: string; date: string }[]>`
    select ca.member_id as a, cb.member_id as b, si.date
    from check_in ca
    join check_in cb on cb.session_id = ca.session_id and ca.member_id < cb.member_id
    join session_instance si on si.id = ca.session_id
    where ca.shared and cb.shared and si.date < ${week}`;
  for (const { a, b } of pairs) {
    const s = advanceStreaks(met.filter((m) => m.a === a && m.b === b).map((m) => m.date), week);
    await sql`insert into pair_streak (a, b, weeks, multiplier, paused, last_week_met)
      values (${a}, ${b}, ${s.weeks}, ${s.multiplier}, ${s.paused}, ${s.lastWeekMet})
      on conflict (a, b) do update set weeks = excluded.weeks, multiplier = excluded.multiplier,
        paused = excluded.paused, last_week_met = excluded.last_week_met`;
  }
}
