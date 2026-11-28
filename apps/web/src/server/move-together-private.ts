// The private store (packs/move-together/companion.md, section 3): her wearable data, the companion's moments and
// memory, her feeling scores and her answers. The only module that reads or writes the private_* tables.
// Who may import it: the member's own routes (app/api/members/[id]/...) and the demo reset. Nothing a friend, a club
// screen or a clinician page reaches may import it, directly or through another module: test/move-together.test.ts
// walks the imports to check. Today it lives on the server, beside the rest, because the data is made up.
// Never write "everything stays on the device": the model runs in the cloud through the gateway.
import type { Sql } from "@base/db";
import type { AgentAction, Answer, CareLevel, DelegateAction, MandateLevel } from "@base/shared";
import { MANDATE_DEFAULTS } from "./move-together-delegate.ts";

export const PRIVATE_TABLES = [
  "private_profile",
  "private_wearable_day",
  "private_signal",
  "private_moment",
  "private_answer",
  "private_memory",
  "private_mandate",
  "private_action",
] as const;

/** Her level for an action: her row in the mandate, else the default. */
export async function mandateLevel(sql: Sql, memberId: string, action: DelegateAction): Promise<MandateLevel> {
  const [row] = await sql<{ level: MandateLevel }[]>`
    select level from private_mandate where member_id = ${memberId} and action = ${action}`;
  return row?.level ?? MANDATE_DEFAULTS.find((e) => e.action === action)!.level;
}

/** One line of "What I did for you", with what undo needs to restore the state before it. */
export type LoggedAction = AgentAction & { params: Record<string, string> };

type ActionRow = {
  id: string; member_id: string; action: AgentAction["action"]; params: Record<string, string>; origin: AgentAction["origin"];
  outcome: AgentAction["outcome"]; reason: AgentAction["reason"]; text: string; session_id: string | null; at: string;
  undo_until: string | null;
};
const toAction = (r: ActionRow): LoggedAction => ({
  id: r.id, memberId: r.member_id, action: r.action, origin: r.origin, outcome: r.outcome, reason: r.reason, text: r.text,
  sessionId: r.session_id, at: r.at, undoUntil: r.undo_until, params: r.params,
});

export async function logAction(sql: Sql, a: LoggedAction): Promise<void> {
  await sql`insert into private_action (id, member_id, action, params, origin, outcome, reason, text, session_id, at, undo_until)
    values (${a.id}, ${a.memberId}, ${a.action}, ${sql.json(a.params)}, ${a.origin}, ${a.outcome}, ${a.reason}, ${a.text},
      ${a.sessionId}, ${a.at}, ${a.undoUntil})`;
}

export async function findAction(sql: Sql, memberId: string, actionId: string): Promise<LoggedAction | null> {
  const [row] = await sql<ActionRow[]>`select * from private_action where id = ${actionId} and member_id = ${memberId}`;
  return row ? toAction(row) : null;
}

/** Her log up to `until`, newest first. */
export async function listActions(sql: Sql, memberId: string, until: string): Promise<LoggedAction[]> {
  const rows = await sql<ActionRow[]>`
    select * from private_action where member_id = ${memberId} and at <= ${until} order by at desc, id desc`;
  return rows.map(toAction);
}

export async function markUndone(sql: Sql, actionId: string, text: string): Promise<void> {
  await sql`update private_action set outcome = 'undone', text = ${text}, undo_until = null where id = ${actionId}`;
}

/** Her answer to a moment, kept as she gave it. Answering the same moment again keeps the latest answer. */
export async function saveAnswer(sql: Sql, a: Answer, level: CareLevel): Promise<void> {
  await sql`insert into private_answer (id, member_id, moment_id, kind, choice, feeling, words, level, at)
    values (${a.id}, ${a.memberId}, ${a.momentId}, ${a.kind}, ${a.choice}, ${a.feeling}, ${a.words}, ${level}, ${a.at})
    on conflict (id) do update set choice = excluded.choice, feeling = excluded.feeling, words = excluded.words,
      level = excluded.level, at = excluded.at`;
}

/** The ids of the moments she has answered by `until`: moments() stops showing them. */
export async function answeredMoments(sql: Sql, memberId: string, until: string): Promise<string[]> {
  const rows = await sql<{ moment_id: string }[]>`
    select distinct moment_id from private_answer where member_id = ${memberId} and at <= ${until}`;
  return rows.map((r) => r.moment_id);
}

/** For the demo reset only: deletes what the app wrote to the private store and keeps the seeded history. */
export async function clearPrivate(sql: Sql): Promise<void> {
  for (const t of ["private_moment", "private_answer", "private_memory", "private_action"]) await sql`delete from ${sql(t)} where source = 'app'`;
}
