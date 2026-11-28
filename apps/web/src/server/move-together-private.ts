// The private store (packs/move-together/companion.md, section 3): her wearable data, the companion's moments and
// memory, her feeling scores and her answers. The only module that reads or writes the private_* tables.
// Who may import it: the member's own routes (app/api/members/[id]/...) and the demo reset. Nothing a friend, a club
// screen or a clinician page reaches may import it, directly or through another module: test/move-together.test.ts
// walks the imports to check. Today it lives on the server, beside the rest, because the data is made up.
// Never write "everything stays on the device": the model runs in the cloud through the gateway.
import type { Sql } from "@base/db";
import type { AgentAction, DelegateAction, Mandate, MandateLevel, UpdateMandate } from "@base/shared";
import { MANDATE_DEFAULTS } from "./move-together-delegate.ts";
import { dayName } from "./move-together-stub.ts";
import { say } from "./move-together-words.ts";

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
  await sql`delete from private_mandate`; // nothing seeds it: every row is one the demo set
  for (const t of ["private_moment", "private_answer", "private_memory", "private_action", "private_busy"]) await sql`delete from ${sql(t)} where source = 'app'`;
}

type MandateRow = {
  action: DelegateAction; level: MandateLevel; pattern_id: string | null; friend_id: string | null;
  friend: string | null; activity: string | null; date: string | null; start: string | null;
};

/** "What I may do for you": the defaults, with her rows over them. A standing booking's label names the pattern's
 *  activity, weekday and time, and the friend. */
export async function readMandate(sql: Sql, memberId: string): Promise<Mandate> {
  const rows = await sql<MandateRow[]>`
    select pm.action, pm.level, pm.standing_pattern_id as pattern_id, pm.standing_friend_id as friend_id,
      fu.name as friend, at.label as activity, si.date, sp.start
    from private_mandate pm
    left join session_pattern sp on sp.id = pm.standing_pattern_id
    left join lateral (select activity, date from session_instance where pattern_id = sp.id order by date limit 1) si on true
    left join activity_type at on at.id = si.activity
    left join app_user fu on fu.id = pm.standing_friend_id
    where pm.member_id = ${memberId}`;
  const mine = new Map(rows.map((r) => [r.action, r]));
  const entries = MANDATE_DEFAULTS.map((d) => {
    const r = mine.get(d.action);
    if (!r) return d;
    const vars = { activity: r.activity ?? r.pattern_id ?? "", day: r.date ? dayName(r.date) : "", start: r.start ?? "", friend: r.friend ?? "" };
    const standing = r.pattern_id
      ? { patternId: r.pattern_id, friendId: r.friend_id, label: say(r.friend ? "standingLabelWith" : "standingLabel", vars) }
      : null;
    return { ...d, level: r.level, standing };
  });
  return { memberId, entries };
}

/** Sets one level, and the standing booking with it (only book at auto has one; any other change clears it). The
 *  route checks canSet() first. "no_member", or "bad_standing" for a pattern that doesn't exist or a friend who isn't
 *  hers. */
export async function writeMandate(sql: Sql, memberId: string, input: UpdateMandate): Promise<Mandate | "no_member" | "bad_standing"> {
  const [known] = await sql`select 1 from member where id = ${memberId}`;
  if (!known) return "no_member";
  const s = input.standing ?? null;
  if (s) {
    const [ok] = await sql`select (select count(*) from session_pattern where id = ${s.patternId})::int as p,
      (select count(*) from friendship where a = least(${memberId}, ${s.friendId ?? ""}) and b = greatest(${memberId}, ${s.friendId ?? ""}))::int as f`;
    if (!ok?.p || (s.friendId && !ok.f)) return "bad_standing";
  }
  await sql`insert into private_mandate (member_id, action, level, standing_pattern_id, standing_friend_id)
    values (${memberId}, ${input.action}, ${input.level}, ${s?.patternId ?? null}, ${s?.friendId ?? null})
    on conflict (member_id, action) do update set level = excluded.level,
      standing_pattern_id = excluded.standing_pattern_id, standing_friend_id = excluded.standing_friend_id`;
  return readMandate(sql, memberId);
}
