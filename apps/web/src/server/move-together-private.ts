// The private store (packs/move-together/companion.md, section 3): her wearable data, the companion's moments and
// memory, her feeling scores and her answers. The only module that reads or writes the private_* tables.
// Who may import it: the member's own routes (app/api/members/[id]/...) and the demo reset. Nothing a friend, a club
// screen or a clinician page reaches may import it, directly or through another module: test/move-together.test.ts
// walks the imports to check. Today it lives on the server, beside the rest, because the data is made up.
// Never write "everything stays on the device": the model runs in the cloud through the gateway.
import type { Sql } from "@base/db";
import type { AgentAction, DelegateAction, MandateLevel } from "@base/shared";
import { randomUUID } from "node:crypto";
import type { MemoryLine } from "@base/shared";
import { MANDATE_DEFAULTS } from "./move-together-delegate.ts";
import { fold, rowsFor, STEP, type MemoryEvent, type MemoryRow, type Weights } from "./move-together-memory.ts";
import { CareLevel, Moment } from "@base/shared";
import { MOMENT_FORM, type CompanionMember } from "./move-together-companion.ts";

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

// ── Memory (companion.md, section 13): one row per event, added up by fold() at now() ─────────────────────────────

/** `ref` names what the rows come from (a moment, an action): the same event remembered twice writes nothing more. */
const insertMemory = async (sql: Sql, memberId: string, rows: MemoryRow[], ref?: string) => {
  for (const r of rows)
    await sql`insert into private_memory (id, member_id, kind, key, text, weight, at, forgets)
      values (${ref ? `mem-${ref}-${r.kind}-${r.key}` : `mem-${randomUUID()}`}, ${memberId}, ${r.kind}, ${r.key}, ${r.text}, ${r.weight}, ${r.at}, ${r.forgets})
      on conflict (id) do nothing`;
};

/** Remembers one event, once per `ref`. */
export async function remember(sql: Sql, memberId: string, event: MemoryEvent, at: string, ref: string): Promise<void> {
  await insertMemory(sql, memberId, rowsFor(event, at), ref);
}

/** Her words, kept as she gave them, as a line of kind `answer` (its key is the moment's id). Once per moment. */
export async function rememberWords(sql: Sql, memberId: string, momentId: string, text: string, at: string): Promise<void> {
  await insertMemory(sql, memberId, [{ kind: "answer", key: momentId, weight: 0, text, at, forgets: false }], momentId);
}

/** A session's activity id and start, for an event about it. Null when the session is unknown. */
export async function sessionFacts(sql: Sql, sessionId: string): Promise<{ activity: string; start: string; date: string; label: string } | null> {
  const [s] = await sql<{ activity: string; start: string; date: string; label: string }[]>`
    select si.activity, si.start, si.date, t.label from session_instance si join activity_type t on t.id = si.activity where si.id = ${sessionId}`;
  return s ?? null;
}

/** What the companion remembers about her at `now`: the lines for her screen, and the weights plain code reads.
 *  A check-in up to `now` counts too: her activity, and each friend who checked in to the same session. */
export async function recall(sql: Sql, memberId: string, now: string): Promise<{ lines: MemoryLine[]; weights: Weights }> {
  const stored = await sql<{ kind: MemoryRow["kind"]; key: string; weight: string; text: string; at: string; forgets: boolean }[]>`
    select kind, key, weight, text, at, forgets from private_memory where member_id = ${memberId} and at <= ${now}`;
  const checkIns = await sql<{ at: string; activity: string; friends: string[] }[]>`
    select ci.at, si.activity, coalesce(array_agg(o.member_id) filter (where o.member_id is not null), '{}') as friends
    from check_in ci join session_instance si on si.id = ci.session_id
    left join check_in o on o.session_id = ci.session_id and o.member_id <> ci.member_id and o.at <= ${now}
      and exists (select 1 from friendship f where (f.a = ci.member_id and f.b = o.member_id) or (f.b = ci.member_id and f.a = o.member_id))
    where ci.member_id = ${memberId} and ci.at <= ${now}
    group by ci.id, ci.at, si.activity`;
  const rows: MemoryRow[] = [
    ...stored.map((r) => ({ ...r, weight: Number(r.weight) })),
    ...checkIns.flatMap((c) => [
      { kind: "activity" as const, key: c.activity, weight: STEP.checkIn, text: "", at: c.at, forgets: false },
      ...c.friends.map((f) => ({ kind: "friend" as const, key: f, weight: STEP.checkIn, text: "", at: c.at, forgets: false })),
    ]),
  ];
  const activity = Object.fromEntries((await sql<{ id: string; label: string }[]>`select id, label from activity_type`).map((a) => [a.id, a.label]));
  const friend = Object.fromEntries((await sql<{ id: string; name: string }[]>`select id, name from app_user`).map((u) => [u.id, u.name]));
  return fold(memberId, rows, now, { activity, friend });
}

/** Deletes one line: her rows for it go, and a `forgets` row keeps older check-ins from bringing it back. False when
 *  she has no such line at `now`. */
export async function forget(sql: Sql, memberId: string, lineId: string, now: string): Promise<boolean> {
  const line = (await recall(sql, memberId, now)).lines.find((l) => l.id === lineId);
  if (!line) return false;
  await sql`delete from private_memory where member_id = ${memberId} and kind = ${line.kind} and key = ${line.key} and at <= ${now}`;
  await insertMemory(sql, memberId, [{ kind: line.kind, key: line.key, weight: 0, text: "", at: now, forgets: true }]);
  return true;
}

/** Her own words for a line, in place of the fixed sentence. The weight doesn't move. False when there is no such line. */
export async function editLine(sql: Sql, memberId: string, lineId: string, text: string, now: string): Promise<boolean> {
  const line = (await recall(sql, memberId, now)).lines.find((l) => l.id === lineId);
  if (!line) return false;
  await insertMemory(sql, memberId, [{ kind: line.kind, key: line.key, weight: 0, text, at: now, forgets: false }]);
  return true;
}

/** For the demo reset only: deletes what the app wrote to the private store and keeps the seeded history. */
export async function clearPrivate(sql: Sql): Promise<void> {
  for (const t of ["private_moment", "private_answer", "private_memory", "private_action", "private_busy"]) await sql`delete from ${sql(t)} where source = 'app'`;
}

// ── The companion's moments (companion.md, section 4) — owner: ai ────────────────────────────────────────────────

type MomentRow = {
  id: string; member_id: string; kind: string; at: string; text: string; action: string | null; status: string;
  s_id: string | null; s_name: string | null; s_date: string | null; s_start: string | null; s_activity: string | null;
  friend_name: string | null;
  r_id: string | null; r_name: string | null; r_date: string | null; r_start: string | null; r_activity: string | null;
};

/** A private_moment row, with its session, friend and replaced booking joined, as the card the phone shows. The
 *  buttons come from MOMENT_FORM by kind. shortcut: the replaced booking's friend is not stored, so it is null. */
function toMoment(r: MomentRow): Moment {
  const kind = r.kind as Moment["kind"];
  return Moment.parse({
    id: r.id,
    memberId: r.member_id,
    kind,
    at: r.at,
    text: r.text,
    session: r.s_id ? { id: r.s_id, name: r.s_name, activity: r.s_activity, date: r.s_date, start: r.s_start } : null,
    friendName: r.friend_name,
    action: r.action,
    replaces: r.r_id
      ? { id: r.r_id, name: r.r_name, activity: r.r_activity, date: r.r_date, start: r.r_start, friendName: null }
      : null,
    ...MOMENT_FORM[kind],
  });
}

const dayBefore = (day: string): string => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/**
 * What GET /api/members/:id/moment needs from the private store at `now`: whether she is in incognito, her moments of
 * the day so far (open or not, for the budget), and her care level. The level is the one of her latest answer given
 * today or yesterday, else carry_on (proposed: ease off lasts into the next day). `loaded` is false while the private
 * store holds no moment for her at all (the history is not seeded yet). Null when she is not a member.
 */
export async function readCompanion(
  sql: Sql,
  memberId: string,
  now: string,
): Promise<{ member: CompanionMember; level: CareLevel; loaded: boolean } | null> {
  const [member] = await sql<{ id: string; incognito: boolean }[]>`select id, incognito from member where id = ${memberId}`;
  if (!member) return null;
  const today = now.slice(0, 10);
  const rows = await sql<MomentRow[]>`
    select pm.id, pm.member_id, pm.kind, pm.at, pm.text, pm.action, pm.status,
      s.id as s_id, s.name as s_name, s.date as s_date, s.start as s_start, sa.label as s_activity,
      f.name as friend_name,
      r.id as r_id, r.name as r_name, r.date as r_date, r.start as r_start, ra.label as r_activity
    from private_moment pm
      left join session_instance s on s.id = pm.session_id
      left join activity_type sa on sa.id = s.activity
      left join app_user f on f.id = pm.friend_id
      left join session_instance r on r.id = pm.replaces_session_id
      left join activity_type ra on ra.id = r.activity
    where pm.member_id = ${memberId} and pm.at >= ${`${today}T00:00:00`} and pm.at <= ${now}
    order by pm.at`;
  const [any] = await sql<{ n: number }[]>`select count(*)::int as n from private_moment where member_id = ${memberId}`;
  const [answer] = await sql<{ level: string }[]>`
    select level from private_answer
    where member_id = ${memberId} and at >= ${`${dayBefore(today)}T00:00:00`} and at <= ${now}
    order by at desc limit 1`;
  return {
    member: { id: member.id, incognito: member.incognito, moments: rows.map((r) => ({ moment: toMoment(r), open: r.status === "open" })) },
    level: CareLevel.parse(answer?.level ?? "carry_on"),
    loaded: (any?.n ?? 0) > 0,
  };
}
