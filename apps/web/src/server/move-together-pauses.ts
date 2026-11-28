// Pausing a week (spec 4; companion.md, section 6): she sits a week out and nothing is lost. A pause carries no reason
// (if she gives one, it's one of her answers, in the private store), and friends only ever see "paused" for the pair.
// Its one effect here: no invitations for her that week (shouldNotify). Owner: game.
import { today } from "@base/core";
import type { Sql } from "@base/db";
import type { CreatePause, Pause } from "@base/shared";
import { weekOf } from "./move-together-game.ts";
import { say } from "./move-together-words.ts";

export type PauseOutcome = { created: boolean; pause: Pause } | { status: 404 | 409; error: string };

/** Pauses the week holding `week` (any day of it), once. A week already over is refused. */
export async function pauseWeek(sql: Sql, input: CreatePause): Promise<PauseOutcome> {
  const [me] = await sql`select 1 from member where id = ${input.memberId}`;
  if (!me) return { status: 404, error: `no member "${input.memberId}"` };
  const { monday, sunday } = weekOf(input.week);
  if (sunday < today()) return { status: 409, error: say("weekOver") };
  const [made] = await sql`insert into pause (member_id, week, set_by) values (${input.memberId}, ${monday}, 'member')
    on conflict (member_id, week) do nothing returning 1`;
  const [row] = await sql<{ set_by: Pause["setBy"] }[]>`select set_by from pause where member_id = ${input.memberId} and week = ${monday}`;
  return { created: !!made, pause: { memberId: input.memberId, week: monday, setBy: row!.set_by } };
}
