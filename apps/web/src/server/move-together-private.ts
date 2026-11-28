// The private store (packs/move-together/companion.md, section 3): her wearable data, the companion's moments and
// memory, her feeling scores and her answers. The only module that reads or writes the private_* tables.
// Who may import it: the member's own routes (app/api/members/[id]/...) and the demo reset. Nothing a friend, a club
// screen or a clinician page reaches may import it, directly or through another module: test/move-together.test.ts
// walks the imports to check. Today it lives on the server, beside the rest, because the data is made up.
// Never write "everything stays on the device": the model runs in the cloud through the gateway.
import type { Sql } from "@base/db";
import type { AgentAction, DelegateAction, MandateLevel } from "@base/shared";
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
  "private_busy",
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

/** The sessions among `sessionIds` that clash with one of her busy blocks. Plain code, before the ranker sees any
 *  candidate (companion.md, section 13). Unknown session ids are left out. */
export async function clashes(sql: Sql, memberId: string, sessionIds: string[]): Promise<Set<string>> {
  if (sessionIds.length === 0) return new Set();
  const rows = await sql<{ id: string }[]>`
    with s as (select si.id, (si.date || 'T' || si.start || ':00') as starts_at,
        to_char((si.date || ' ' || si.start)::timestamp + make_interval(mins => si.duration_min), 'YYYY-MM-DD"T"HH24:MI:SS') as ends_at
      from session_instance si where si.id in ${sql(sessionIds)})
    select distinct s.id from s join private_busy b on b.member_id = ${memberId}
      and b.starts_at < s.ends_at and b.ends_at > s.starts_at`;
  return new Set(rows.map((r) => r.id));
}

/** Free or busy for one session, and nothing else: the only way a friend's calendar is read, so no label leaves. */
export async function isFree(sql: Sql, memberId: string, sessionId: string): Promise<boolean> {
  return !(await clashes(sql, memberId, [sessionId])).has(sessionId);
}

/** For the demo reset only: deletes what the app wrote to the private store and keeps the seeded history. */
export async function clearPrivate(sql: Sql): Promise<void> {
  for (const t of ["private_moment", "private_answer", "private_memory", "private_action", "private_busy"]) await sql`delete from ${sql(t)} where source = 'app'`;
}
