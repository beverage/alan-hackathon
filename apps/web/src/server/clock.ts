// The demo clock outlives a restart: every step writes it to one row, and the server reads it back when it starts
// (instrumentation.ts). No row means DEMO_NOW, then the wall clock. companion.md section 8, "How a step works".
// shortcut: the clock is held in this process's memory between steps, so one container only; read the row on every
// request if the service ever runs more than one.
import { setNow } from "@base/core";
import type { Sql } from "@base/db";

export async function saveClock(sql: Sql, wall: string | null): Promise<void> {
  if (wall === null) await sql`delete from demo_clock`;
  else await sql`insert into demo_clock (id, now) values (true, ${wall}) on conflict (id) do update set now = excluded.now`;
  setNow(wall);
}

export async function loadClock(sql: Sql): Promise<void> {
  const [row] = await sql<{ now: string }[]>`select now from demo_clock`;
  setNow(row?.now ?? null);
}


const state = globalThis as { __clockChange?: Promise<void> };

/** A single clock serves this process. Overlapping steps and resets run in request order. */
export function serializeClockChange<T>(work: () => Promise<T>): Promise<T> {
  const result = (state.__clockChange ?? Promise.resolve()).then(work);
  state.__clockChange = result.then(() => {}, () => {});
  return result;
}
