// The private store (packs/move-together/companion.md, section 3): her wearable data, the companion's moments and
// memory, her feeling scores and her answers. The only module that reads or writes the private_* tables.
// Who may import it: the member's own routes (app/api/members/[id]/...) and the demo reset. Nothing a friend, a club
// screen or a clinician page reaches may import it, directly or through another module: test/move-together.test.ts
// walks the imports to check. Today it lives on the server, beside the rest, because the data is made up.
// Never write "everything stays on the device": the model runs in the cloud through the gateway.
import { z } from "zod";
import type postgres from "postgres";
import { SlowWeek, WearableEntry, WearableMetrics, WearableTopic } from "../../../../packages/shared/src/wearable-context.ts";
import { randomUUID } from "node:crypto";
import type { QuerySql, Sql } from "@base/db";
import type { AgentAction, Answer, CareLevel, DelegateAction, MandateEntry, MandateLevel, MemoryLine, Moment, PauseReason } from "@base/shared";
import { sharingFriends } from "./move-together-friends.ts";
import { weekOf } from "./move-together-game.ts";
import { MANDATE_DEFAULTS } from "./move-together-delegate.ts";
import { fold, memoryAllows, rowsFor, STEP, type MemoryEvent, type MemoryRow, type Weights } from "./move-together-memory.ts";
import { momentLine, say } from "./move-together-words.ts";
import { isWearableCheck, type WearableDay } from "./wearable-check-in.ts";
import { wordedText, type WordingStore } from "./move-together-wording.ts";

export const PRIVATE_TABLES = [
  "private_profile",
  "private_conversation_topic",
  "private_chat_turn",
  "private_wellbeing_goal",
  "private_goal_report",
  "private_morning_agenda",
  "private_wearable_day",
  "private_signal",
  "private_moment",
  "private_answer",
  "private_memory",
  "private_mandate",
  "private_action",
  "private_busy",
  "private_wearable_source",
  "private_wearable_context",
  "private_pause_reason",
] as const;

/** Her level for an action: her row in the mandate, else the default. A standing booking makes `book` auto for its
 *  session pattern only: any other session is still "ask first". */
export async function mandateLevel(sql: QuerySql, memberId: string, action: DelegateAction, patternId?: string | null): Promise<MandateLevel> {
  const [row] = await sql<{ level: MandateLevel; standing: string | null }[]>`
    select level, standing_pattern_id as standing from private_mandate where member_id = ${memberId} and action = ${action}`;
  if (row?.level === "auto" && row.standing && row.standing !== patternId) return "ask";
  return row?.level ?? MANDATE_DEFAULTS.find((e) => e.action === action)!.level;
}

/** A standing booking: one session pattern, optionally with one friend (companion.md, section 12). */
export type Standing = { patternId: string; friendId: string | null };

/** "What I may do for you": every action at her level, the default where she has no row, with the standing label. */
export async function readMandate(sql: Sql, memberId: string): Promise<MandateEntry[]> {
  const rows = await sql<{ action: DelegateAction; level: MandateLevel; pattern_id: string | null; friend_id: string | null;
    weekday: string | null; start: string | null; label: string | null; friend: string | null }[]>`
    select m.action, m.level, m.standing_pattern_id as pattern_id, u.id as friend_id, p.weekday, p.start,
      t.label, u.name as friend
    from private_mandate m
    left join session_pattern p on p.id = m.standing_pattern_id
    left join club c on c.id = p.club_id left join activity_type t on t.id = c.activity
    left join (${sharingFriends(sql, memberId)}) u on u.id = m.standing_friend_id
    where m.member_id = ${memberId}`;
  return MANDATE_DEFAULTS.map((d) => {
    const r = rows.find((x) => x.action === d.action);
    if (!r) return d;
    const vars = { day: WEEKDAY[r.weekday ?? ""] ?? "", activity: r.label ?? "", start: r.start ?? "", friend: r.friend ?? "" };
    const standing = r.pattern_id
      ? { patternId: r.pattern_id, friendId: r.friend_id, label: say(r.friend ? "standingLabel" : "standingLabelAlone", vars) }
      : null;
    return { ...d, level: r.level, standing };
  });
}

const WEEKDAY: Record<string, string> = {
  mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday",
};

/** Sets her level for one action. Plain code has already checked canSet(); a standing booking is only `book` at auto. */
export async function setMandate(sql: Sql, memberId: string, action: DelegateAction, level: MandateLevel, standing: Standing | null): Promise<void> {
  const s = action === "book" && level === "auto" ? standing : null;
  await sql`insert into private_mandate (member_id, action, level, standing_pattern_id, standing_friend_id)
    values (${memberId}, ${action}, ${level}, ${s?.patternId ?? null}, ${s?.friendId ?? null})
    on conflict (member_id, action) do update set level = excluded.level,
      standing_pattern_id = excluded.standing_pattern_id, standing_friend_id = excluded.standing_friend_id`;
}

/** Every standing booking, for the clock's step. */
export async function standingMandates(sql: Sql): Promise<({ memberId: string } & Standing)[]> {
  const rows = await sql<{ member_id: string; pattern_id: string; friend_id: string | null }[]>`
    select member_id, standing_pattern_id as pattern_id, standing_friend_id as friend_id from private_mandate
    where action = 'book' and level = 'auto' and standing_pattern_id is not null`;
  return rows.map((r) => ({ memberId: r.member_id, patternId: r.pattern_id, friendId: r.friend_id }));
}

/** Sessions the standing booking has already handled for her, whatever came of it: done, refused or undone. So a step
 *  run twice books nothing more, and a booking she undid is never made again. */
export async function standingHandled(sql: Sql, memberId: string): Promise<Set<string>> {
  const rows = await sql<{ session_id: string }[]>`
    select distinct session_id from private_action
    where member_id = ${memberId} and action = 'book' and origin = 'standing' and session_id is not null`;
  return new Set(rows.map((r) => r.session_id));
}


// ── Moments and her answers (companion.md, sections 4 and 8) ───────────────────────────────────────────────────────

type MomentRow = {
  id: string; member_id: string; source: string; kind: Moment["kind"]; at: string; text: string; action: Moment["action"];
  choices: Moment["choices"]; feeling: boolean; words: boolean; friend: string | null; friend_id: string | null;
  s_id: string | null; s_name: string | null; s_activity: string | null; s_date: string | null; s_start: string | null;
  r_id: string | null; r_name: string | null; r_activity: string | null; r_date: string | null; r_start: string | null; r_friend: string | null;
  answered: boolean; weekly_dose: number | null; replaces_friend_id: string | null;
};

const toMoment = (r: MomentRow): Moment => ({
  id: r.id, memberId: r.member_id, kind: r.kind, at: r.at, text: r.text, action: r.action,
  friendName: r.friend,
  session: r.s_id ? { id: r.s_id, name: r.s_name!, activity: r.s_activity!, date: r.s_date!, start: r.s_start! } : null,
  replaces: r.r_id
    ? { id: r.r_id, name: r.r_name!, activity: r.r_activity!, date: r.r_date!, start: r.r_start!, friendName: r.r_friend }
    : null,
  choices: r.choices, feeling: r.feeling, words: r.words,
});

const isSocialOffer = (action: Moment["action"], kind: Moment["kind"], friend: string | null, oldFriend: string | null) =>
  (action === "book" || action === "swap_gentler") && !!(friend || oldFriend || kind === "standing_offer");

/** Her moments up to `now`, each with whether she has answered it by `now`, and the id of the friend it names (for
 *  memory: moments() checks the friend's weight; never sent out, Moment.parse drops it). A moment is whole: its session
 *  and the one a yes gives up, read from the sessions, so the card shows what the session is now. */
async function momentRows(
  sql: Sql, memberId: string, now: string, momentId?: string,
): Promise<(Moment & { answered: boolean; friendId: string | null; weeklyDose: number | null; socialPaused: boolean })[]> {
  const rows = await sql<MomentRow[]>`
    with visible as (${sharingFriends(sql, memberId)})
    select m.id, m.member_id, m.source, m.kind, m.at, m.text, m.action, m.choices, m.feeling, m.words, f.name as friend, m.friend_id,
      s.id as s_id, s.name as s_name, st.label as s_activity, s.date as s_date, s.start as s_start,
      r.id as r_id, r.name as r_name, rt.label as r_activity, r.date as r_date, r.start as r_start, rf.name as r_friend, m.replaces_friend_id,
      case when m.kind = 'dose_reached' then
        (select p.weekly_dose from plan p where p.member_id = m.member_id and p.status = 'approved'
         order by p.approved_at desc nulls last, p.id limit 1) end as weekly_dose,
      exists (select 1 from private_answer a where a.moment_id = m.id and a.member_id = m.member_id and a.at <= ${now}) as answered
    from private_moment m
    left join visible f on f.id = m.friend_id
    left join session_instance s on s.id = m.session_id left join activity_type st on st.id = s.activity
    left join session_instance r on r.id = m.replaces_session_id left join activity_type rt on rt.id = r.activity
    left join visible rf on rf.id = m.replaces_friend_id
    where (m.friend_id is null or f.id is not null or (m.kind = 'slow_start' and m.source = 'history')) and (m.replaces_friend_id is null or rf.id is not null)
      and m.status <> 'expired' and m.member_id = ${memberId} and m.at <= ${now} ${momentId ? sql`and m.id = ${momentId}` : sql``}
    order by m.at`;
  const kept: MomentRow[] = [];
  for (const r of rows) {
    if (r.kind === "dose_reached") {
      if (r.weekly_dose !== null) kept.push({ ...r, text: momentLine("dose_reached", { dose: r.weekly_dose }) });
      continue;
    }
    if (r.kind !== "slow_start" || isWearableCheck(r.id)) { kept.push(r); continue; }
    const card = await slowStartCard(sql, memberId, r);
    if (card) kept.push(card);
  }
  // A pause can be set after the trigger ran. Resolve it against the actual friend/session on this read,
  // including a slow-start pick that replaced the seed's friend. A private follow-up still belongs to her.
  const offers = kept.filter(r => r.s_date && isSocialOffer(r.action, r.kind, r.friend_id, r.replaces_friend_id));
  const currentWeek = weekOf(now.slice(0, 10)).monday;
  const weeks = [...new Set([currentWeek, ...offers.map(r => weekOf(r.s_date!).monday)])];
  const relevantMembers = [...new Set([memberId, ...offers.flatMap(r => [r.friend_id, r.replaces_friend_id]).filter((id): id is string => !!id)])];
  const pauses = offers.length ? await sql<{ member_id: string; week: string }[]>`
    select member_id, week from pause where member_id in ${sql(relevantMembers)} and week in ${sql(weeks)}` : [];
  const blocked = new Set(offers.filter(r => pauses.some(p =>
    (p.member_id === memberId || p.member_id === r.friend_id || p.member_id === r.replaces_friend_id)
    && (p.week === currentWeek || p.week === weekOf(r.s_date!).monday))).map(r => r.id));
  return kept.map((r) => ({ ...toMoment(r), answered: r.answered, friendId: r.friend_id, weeklyDose: r.weekly_dose, socialPaused: blocked.has(r.id) }));
}

export type ChatTurn = { id: string; summary_key: string | null; conversation_summary: string | null; question: string; reply: string; local_readings: boolean; offered_ids: string[] | null };

export async function chatHistory(sql: Sql, member: string, at: string): Promise<ChatTurn[]> {
  return sql<ChatTurn[]>`
    select id, summary_key, conversation_summary, question, reply, local_readings, offered_ids from private_chat_turn
    where member_id = ${member} and at <= ${at} order by at, id`;
}

export async function saveConversationSummary(sql: Sql, member: string, id: string, fingerprint: string, summary: string) {
  await sql`update private_chat_turn set summary_key = ${fingerprint}, conversation_summary = ${summary}
    where member_id = ${member} and id = ${id}`;
}

export async function saveChatTurn(sql: Sql, member: string, at: string, question: string, reply: string, offers: string[] | null, localReadings = false) {
  await sql`insert into private_chat_turn (member_id, at, question, reply, offered_ids, local_readings)
    values (${member}, ${at}, ${question}, ${reply}, ${offers}::text[], ${localReadings})`;
}

export type CoachingDomain = "mental" | "social" | "physical" | "sessions";

export async function coachingContext(sql: Sql, memberId: string, at: string, followUp: boolean) {
  // Dropping the old topic on unrelated turns prevents a later “another idea” reviving it.
  const [row] = await sql<{ topic: CoachingDomain; activity_id: string | null; recent: boolean }[]>`delete from private_conversation_topic
    where member_id = ${memberId} returning topic, activity_id, expires_at > clock_timestamp()
      and at::timestamp between ${at}::timestamp - interval '15 minutes' and ${at}::timestamp as recent`;
  return followUp && row?.recent ? row : null;
}

export async function keepCoachingContext(sql: Sql, memberId: string, topic: CoachingDomain, at: string, activityId: string | null = null) {
  await sql`insert into private_conversation_topic (member_id, topic, at, expires_at, activity_id)
    values (${memberId}, ${topic}, ${at}, clock_timestamp() + interval '15 minutes', ${activityId})
    on conflict (member_id) do update set topic = excluded.topic, at = excluded.at, expires_at = excluded.expires_at, activity_id = excluded.activity_id`;
}

export type WellbeingKind = "mental" | "social";
type WellbeingGoal = { kind: WellbeingKind; action: string; target: number; completed: number; doneToday: boolean };

export function wellbeingGoals(sql: QuerySql, memberId: string, at: string) {
  const day = at.slice(0, 10);
  const { monday } = weekOf(day);
  return sql<WellbeingGoal[]>`select g.kind, g.action, g.target, count(r.day)::int as completed,
    coalesce(bool_or(r.day = ${day}), false) as "doneToday" from private_wellbeing_goal g
    left join private_goal_report r on r.member_id = g.member_id and r.kind = g.kind
      and r.day >= ${monday} and r.reported_at <= ${at}
    where g.member_id = ${memberId} and g.set_at <= ${at}
    group by g.member_id, g.kind order by g.kind`;
}

export async function changeWellbeingGoal(sql: Sql, memberId: string, kind: WellbeingKind, at: string,
  change: { action: string; target: number } | "remove" | "complete") {
  return sql.begin(async tx => {
    // Serialize edits, erasure and concurrent completion retries for this member.
    await tx`select id from member where id = ${memberId} for update`;
    const [goal] = await tx<{ action: string; target: number; set_at: string }[]>`
      select action, target, set_at from private_wellbeing_goal where member_id = ${memberId} and kind = ${kind}`;
    if (change === "complete") {
      if (!goal || goal.set_at > at) return "missing";
      const saved = await tx`insert into private_goal_report (member_id, kind, day, reported_at)
        values (${memberId}, ${kind}, ${at.slice(0, 10)}, ${at})
        on conflict do nothing returning day`;
      if (!saved.length) return "already";
    } else {
      if (change === "remove" || (goal && goal.action !== change.action))
        await tx`delete from private_wellbeing_goal where member_id = ${memberId} and kind = ${kind}`;
      if (change !== "remove")
        await tx`insert into private_wellbeing_goal (member_id, kind, action, target, set_at)
          values (${memberId}, ${kind}, ${change.action}, ${change.target}, ${at})
          on conflict (member_id, kind) do update set target = excluded.target`;
    }
    return "saved";
  });
}

export async function morningAgendaTime(sql: Sql, memberId: string): Promise<string | null> {
  const [row] = await sql<{ send_at: string }[]>`select send_at from private_morning_agenda where member_id = ${memberId}`;
  return row?.send_at ?? null;
}

export async function setMorningAgenda(sql: Sql, memberId: string, time: string | null, at: string) {
  await sql.begin(async tx => {
    if (time) {
      await tx`insert into private_morning_agenda (member_id, send_at, enabled_at) values (${memberId}, ${time}, ${at})
        on conflict (member_id) do update set send_at = excluded.send_at, enabled_at = excluded.enabled_at
        where private_morning_agenda.send_at <> excluded.send_at`;
    } else {
      await tx`delete from private_morning_agenda where member_id = ${memberId}`;
      await tx`update private_moment set status = 'expired' where member_id = ${memberId}
        and id = ${`morning-agenda/${memberId}/${at.slice(0, 10)}`}`;
    }
  });
}

export function dueAgendaPreferences(sql: Sql, from: string, to: string) {
  const day = to.slice(0, 10);
  return sql<{ member_id: string; at: string }[]>`
    with scheduled as (
      select a.member_id, a.enabled_at, ${day} || 'T' || a.send_at || ':00' as at
      from private_morning_agenda a join member m on m.id = a.member_id and not m.incognito
      where not exists (select 1 from pause p where p.member_id = m.id and p.week = ${weekOf(day).monday}))
    select member_id, at from scheduled where at > ${from} and at <= ${to} and enabled_at <= at`;
}

/** Lock the live subscription so a simultaneous opt-out also retires this card. */
export async function saveDueAgenda(sql: Sql, card: Moment) {
  await sql.begin(async tx => {
    const [sub] = await tx`select 1 from private_morning_agenda where member_id = ${card.memberId}
      and send_at = ${card.at.slice(11, 16)} and enabled_at <= ${card.at} for update`;
    if (sub) await writeMoment(tx, card);
  });
}

/** Three completed observation days, each from its own next-day snapshot for the same assigned source. */
export async function checkInObservations(sql: Sql, day: string, monday: string) {
  const rows = await sql<{ member_id: string; day: string; metrics: unknown }[]>`
    select src.member_id, c.data_through::text as day, c.metrics
    from private_wearable_source src join private_wearable_context c using (source_id)
    join member m on m.id = src.member_id and not m.incognito
    where c.demo_day between ${day}::date - 2 and ${day}::date and c.data_through = c.demo_day - 1
      and not exists (select 1 from pause p where p.member_id = m.id and p.week = ${monday})
      and not exists (select 1 from private_moment p where p.id = 'wearable-check/' || m.id || '/' || ${monday})
    order by src.member_id, c.data_through`;
  const byMember = new Map<string, WearableDay[]>();
  for (const row of rows) {
    const metrics = WearableMetrics.safeParse(row.metrics);
    if (!metrics.success) continue;
    const days = byMember.get(row.member_id) ?? [];
    days.push({ day: row.day, metrics: metrics.data });
    byMember.set(row.member_id, days);
  }
  return byMember;
}

/** Members whose latest available snapshot describes a slow start this week. A pre-existing rehearsal opener or a
 * card already generated for the same week claims the slot. No older snapshot may override a newer normal week. */
export async function slowStartMembers(sql: Sql, day: string): Promise<string[]> {
  const { monday, sunday } = weekOf(day);
  const rows = await sql<{ member_id: string }[]>`
    with latest as (
      select distinct on (src.member_id) src.member_id, ctx.slow_week
      from private_wearable_source src join private_wearable_context ctx using (source_id)
      join member m on m.id = src.member_id and not m.incognito
      where ctx.demo_day <= ${day} and ctx.data_through <= ${day}
      order by src.member_id, ctx.demo_day desc)
    select member_id from latest l where slow_week->>'status' = 'detected'
      and slow_week->>'week_start_demo' = ${monday} and slow_week->>'known_from_demo' <= ${day}
      and not exists (select 1 from pause p where p.member_id = l.member_id and p.week = ${monday})
      and not exists (select 1 from private_moment m where m.member_id = l.member_id and m.kind = 'slow_start'
        and left(m.at, 10) between ${monday} and ${sunday} and m.status <> 'expired')`;
  return rows.map(r => r.member_id);
}

/** A slow_start card follows her data (decision 2026-11-28-1331). With no snapshot by that day, the scripted card
 *  stands, so the demo and CI run without the private import. With one, it comes only when the slow week is detected
 *  and known by then, and plain code picks what it proposes (slowStartPick); with nothing to propose, no card. */
async function slowStartCard(sql: Sql, memberId: string, r: MomentRow): Promise<MomentRow | null> {
  const day = r.at.slice(0, 10);
  const ctx = await readCompanionContext(sql, memberId, day, "slow_week");
  if (ctx.status === "unavailable") return r.source === "history" && (!r.friend_id || r.friend) ? r : null;
  const week = ctx.evidence as z.infer<typeof SlowWeek>;
  if (week.status !== "detected" || week.known_from_demo > day || week.week_start_demo !== weekOf(day).monday) return null;
  // Generated cards pin the friend and session chosen when the signal was available.
  if (r.source === "app") return r;
  const pick = await slowStartPick(sql, memberId, r.at);
  if (!pick) return null;
  return { ...r, friend: pick.friend, friend_id: pick.friend_id, s_id: pick.s_id, s_name: pick.s_name, s_activity: pick.s_activity, s_date: pick.s_date,
    s_start: pick.s_start, text: momentLine("slow_start", { friend: pick.friend, activity: pick.s_activity, start: pick.s_start }) };
}

/** What a slow_start card proposes, in plain code (companion.md, sections 4 and 13): a session later that day that a
 *  friend has booked by `at`, in her approved plan, free in her calendar and not kept out by her memory. Only a friend
 *  who shares and is not in incognito is named. Friends she likes going with first, then the earliest; null if none. */
export async function slowStartPick(sql: Sql, memberId: string, at: string) {
  const rows = await sql<{ s_id: string; s_name: string; activity_id: string; s_activity: string; s_date: string; s_start: string;
    friend_id: string; friend: string }[]>`
    select si.id as s_id, si.name as s_name, si.activity as activity_id, t.label as s_activity, si.date as s_date,
      si.start as s_start, fm.id as friend_id, u.name as friend
    from booking b
    join member fm on fm.id = b.member_id and fm.sharing and not fm.incognito
    join app_user u on u.id = fm.id
    join friendship f on (f.a = ${memberId} and f.b = fm.id) or (f.b = ${memberId} and f.a = fm.id)
    join session_instance si on si.id = b.session_id and si.date = ${at.slice(0, 10)} and si.start > ${at.slice(11, 16)}
    join activity_type t on t.id = si.activity
    join plan p on p.member_id = ${memberId} and p.status = 'approved'
      and p.activity_types @> jsonb_build_array(jsonb_build_object('activityId', si.activity))
    where b.created_at <= ${at}
    order by si.start, fm.id`;
  if (!rows.length) return null;
  const busy = await clashes(sql, memberId, rows.map((r) => r.s_id));
  const { weights } = await recall(sql, memberId, at);
  const open = rows.filter((r) => !busy.has(r.s_id) && (weights.friend[r.friend_id] ?? 0) >= 0
    && memoryAllows(weights, { activity: r.activity_id, start: r.s_start }));
  return open.sort((a, b) => (weights.friend[b.friend_id] ?? 0) - (weights.friend[a.friend_id] ?? 0))[0] ?? null;
}

/** Her moments that have come by `now`, answered or not: moments() picks the latest, and the route shows it only while
 *  it is unanswered, so an older card never comes back in its place. */
export const dueMoments = async (sql: Sql, memberId: string, now: string) => worded(sql, await momentRows(sql, memberId, now));

/** A card the companion raises itself, such as asking why after two declines (move-together-companion.ts). Written
 *  once per id, with source 'app', so the demo reset clears it. */
export async function writeMoment(sql: QuerySql, m: Moment, friendId: string | null = null, replacesFriendId: string | null = null): Promise<void> {
  const social = m.session && isSocialOffer(m.action, m.kind, friendId, replacesFriendId);
  await sql`insert into private_moment (id, member_id, kind, at, text, session_id, action, choices, feeling, words, friend_id, replaces_session_id, replaces_friend_id)
    select ${m.id}, ${m.memberId}, ${m.kind}, ${m.at}, ${m.text}, ${m.session?.id ?? null}, ${m.action},
      ${sql.json(m.choices)}, ${m.feeling}, ${m.words}, ${friendId}, ${m.replaces?.id ?? null}, ${replacesFriendId}
    ${social ? sql`where not exists (select 1 from pause p where p.member_id in (${m.memberId}, ${friendId}, ${replacesFriendId})
      and p.week in (${weekOf(m.at.slice(0, 10)).monday}, ${weekOf(m.session!.date).monday}))` : sql``}
    on conflict (id) do nothing`;
}

export async function seedBusyBlock(sql: Sql, block: { id: string; member_id: string; starts_at: string; ends_at: string; label: string }) {
  await sql`insert into private_busy ${sql({ ...block, source: "history" })} on conflict (id) do update set
    starts_at = excluded.starts_at, ends_at = excluded.ends_at, label = excluded.label where private_busy.source = 'history'`;
}

export async function seedMoment(sql: Sql, m: Moment, friendId: string | null, replacesFriendId: string | null) {
  const row = {
    id: m.id, member_id: m.memberId, kind: m.kind, at: m.at, text: m.text, session_id: m.session?.id ?? null,
    friend_id: friendId, action: m.action, replaces_session_id: m.replaces?.id ?? null, replaces_friend_id: replacesFriendId,
    choices: sql.json(m.choices), feeling: m.feeling, words: m.words, source: "history",
  };
  await sql`insert into private_moment ${sql(row)} on conflict (id) do update set kind = excluded.kind, at = excluded.at,
    text = excluded.text, session_id = excluded.session_id, friend_id = excluded.friend_id, action = excluded.action,
    replaces_session_id = excluded.replaces_session_id, replaces_friend_id = excluded.replaces_friend_id,
    choices = excluded.choices, feeling = excluded.feeling, words = excluded.words where private_moment.source = 'history'`;
}

/** Two earlier, explicitly accepted proposals in the made-up demo history. These are inputs to the standing rule. */
export async function seedAcceptedOffers(sql: Sql, offers: { memberId: string; friendId: string; sessionId: string; at: string }[]) {
  for (const o of offers) {
    const id = `accepted/${o.memberId}/${o.sessionId}`;
    await sql.begin(async (tx) => {
      // Older demo databases already have the two fictional check-ins. Leave other installations untouched.
      const [history] = await tx`select 1 from check_in where session_id = ${o.sessionId} and source = 'history'
        and member_id in (${o.memberId}, ${o.friendId}) having count(distinct member_id) = 2`;
      if (!history) return;
      await tx`insert into private_moment (id, member_id, friend_id, session_id, at, kind, action, text, source)
        values (${id}, ${o.memberId}, ${o.friendId}, ${o.sessionId}, ${o.at}, 'friend_going', 'book', 'Join this session?', 'history')
        on conflict (id) do nothing`;
      await tx`insert into private_answer (id, member_id, moment_id, at, kind, choice, level, source)
        select m.id, m.member_id, m.id, m.at, m.kind, 'yes', 'carry_on', 'history'
        from private_moment m where m.id = ${id} and m.source = 'history' and m.member_id = ${o.memberId}
          and m.friend_id = ${o.friendId} and m.session_id = ${o.sessionId} and m.kind = 'friend_going' and m.action = 'book'
          and not exists (select 1 from private_answer a where a.moment_id = m.id)
        on conflict (id) do nothing`;
    });
  }
}

/** Feedback that first asked for a gentler follow-up during this clock step. */
export function easeOffEvents(sql: Sql, from: string, to: string) {
  return sql<{ member_id: string; id: string; at: string }[]>`
    select member_id, id, at from private_answer
    where level = 'ease_off' and at >= ${from} and at < ${to} order by at, id`;
}

/** Count affirmative answers for distinct sessions of this pattern with this friend. */
export async function repeatedYes(sql: Sql, memberId: string, pattern: string, friendId: string, until: string) {
  const [r] = await sql<{ n: number }[]>`
    select count(distinct m.session_id)::int as n from private_moment m
    join private_answer a on a.moment_id = m.id and a.member_id = m.member_id and a.choice = 'yes'
    join session_instance s on s.id = m.session_id
    where m.member_id = ${memberId} and m.friend_id = ${friendId} and m.action = 'book'
      and m.kind <> 'standing_offer' and s.pattern_id = ${pattern} and a.at <= ${until}`;
  return (r?.n ?? 0) >= 3;
}

/** One of her moments, once it has come by `now`; null otherwise. */
export async function findMoment(sql: Sql, memberId: string, momentId: string, now: string): Promise<(Moment & { answered: boolean; socialPaused: boolean }) | null> {
  return (await worded(sql, await momentRows(sql, memberId, now, momentId)))[0] ?? null;
}

/** The model's wording, where the clock's step stored one, filled from each card's own values (move-together-wording.ts). */
async function worded<M extends Moment>(sql: Sql, moments: M[]): Promise<M[]> {
  if (moments.length === 0) return moments;
  const rows = await sql<{ id: string; wording: string }[]>`
    select id, wording from private_moment where id in ${sql(moments.map((m) => m.id))} and wording is not null`;
  const wording = new Map(rows.map((r) => [r.id, r.wording]));
  return moments.map((m) => (wording.has(m.id) ? { ...m, text: wordedText(m, wording.get(m.id)!) } : m));
}

/** What a step of the demo clock needs to word the moments that came in it (wordDue). */
export const wordingStore: WordingStore = {
  toWord: (sql, from, to) => sql<{ memberId: string; momentId: string }[]>`
    select member_id as "memberId", id as "momentId" from private_moment
    where at > ${from} and at <= ${to} and wording is null order by at`,
  cards: (sql, memberId, to) => momentRows(sql, memberId, to),
  care: (sql, memberId, to) => latestCare(sql, memberId, to),
  names: async (sql) =>
    (await sql<{ name: string }[]>`select u.name from member m join app_user u on u.id = m.id`).map((r) => r.name),
  wordOnce: (sql, momentId, generate) => sql.begin(async (tx) => {
    // Wait for an overlapping step before publishing its clock, and reuse the winner's wording.
    const [card] = await tx`select wording from private_moment where id = ${momentId} for update`;
    if (!card || card.wording !== null) return false;
    const wording = await generate();
    if (!wording) return false;
    await tx`update private_moment set wording = ${wording} where id = ${momentId}`;
    return true;
  }),
};

/** Keeps her answer as she gave it, with the care level plain code read from it. Every answer is kept, a second one to
 *  the same card too: a red flag said later must always count. */
export async function saveAnswer(sql: Sql, a: Answer, level: CareLevel): Promise<void> {
  await sql`insert into private_answer (id, member_id, moment_id, kind, choice, feeling, words, level, at)
    values (${a.id}, ${a.memberId}, ${a.momentId}, ${a.kind}, ${a.choice}, ${a.feeling}, ${a.words}, ${level}, ${a.at})`;
}

/** Every answer she gave by `until`, oldest first: moments() backs off from them (companion.md, section 12). */
export async function herAnswers(
  sql: Sql, memberId: string, until: string,
): Promise<Pick<Answer, "momentId" | "choice" | "feeling" | "at">[]> {
  return sql<Pick<Answer, "momentId" | "choice" | "feeling" | "at">[]>`
    select moment_id as "momentId", choice, feeling, at from private_answer
    where member_id = ${memberId} and at <= ${until} order by at, id`;
}

/** Her feeling scores of the last two days up to `now`, oldest first, for careLevel(). */
export async function recentFeelings(sql: Sql, memberId: string, now: string): Promise<number[]> {
  const rows = await sql<{ feeling: number }[]>`
    select feeling from private_answer where member_id = ${memberId} and feeling is not null and at <= ${now}
      and at > to_char(${now}::timestamp - interval '48 hours', 'YYYY-MM-DD"T"HH24:MI:SS') order by at`;
  return rows.map((r) => r.feeling);
}

/** How long "ease off" holds after the answer that brought it (*proposed*; the demo's Thursday is still gentle). */
export const EASE_OFF_HOURS = 48;

const STRICTNESS: Record<CareLevel, number> = { carry_on: 0, ease_off: 1, see_doctor: 2 };
/** The more careful of two levels. */
export const stricter = (a: CareLevel, b: CareLevel): CareLevel => (STRICTNESS[a] >= STRICTNESS[b] ? a : b);

/** Her level of care at `now`, from her stored answers up to it (each kept with its own reading). A later answer that
 *  says nothing about how she feels, such as a plain yes, never lowers it:
 *  - "talk to a doctor" holds once she has said it (*proposed*: what lifts it is open, companion.md section 11);
 *  - "ease off" holds for EASE_OFF_HOURS after the answer that brought it;
 *  - otherwise carry_on. */
export async function latestCare(sql: QuerySql, memberId: string, now: string): Promise<CareLevel> {
  const [row] = await sql<{ doctor: boolean; ease: boolean }[]>`
    select bool_or(level = 'see_doctor') or exists (
      select 1 from private_action where member_id = ${memberId} and at <= ${now}
        and origin = 'said' and reason = 'see_doctor'
    ) as doctor,
      bool_or(level = 'ease_off' and at > to_char(${now}::timestamp - make_interval(hours => ${EASE_OFF_HOURS}), 'YYYY-MM-DD"T"HH24:MI:SS')) as ease
    from private_answer where member_id = ${memberId} and at <= ${now}`;
  return row?.doctor ? "see_doctor" : row?.ease ? "ease_off" : "carry_on";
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

export async function logAction(sql: QuerySql, a: LoggedAction): Promise<void> {
  await sql`insert into private_action (id, member_id, action, params, origin, outcome, reason, text, session_id, at, undo_until)
    values (${a.id}, ${a.memberId}, ${a.action}, ${sql.json(a.params)}, ${a.origin}, ${a.outcome}, ${a.reason}, ${a.text},
      ${a.sessionId}, ${a.at}, ${a.undoUntil})`;
}

export async function findAction(sql: QuerySql, memberId: string, actionId: string): Promise<LoggedAction | null> {
  const [row] = await sql<ActionRow[]>`select * from private_action where id = ${actionId} and member_id = ${memberId}`;
  return row ? toAction(row) : null;
}

/** Her log up to `until`, newest first. */
export async function listActions(sql: QuerySql, memberId: string, until: string): Promise<LoggedAction[]> {
  const rows = await sql<ActionRow[]>`
    select * from private_action where member_id = ${memberId} and at <= ${until} order by at desc, seq desc`;
  return rows.map(toAction);
}

export async function markUndone(sql: QuerySql, actionId: string, text: string): Promise<void> {
  await sql`update private_action set outcome = 'undone', text = ${text}, undo_until = null where id = ${actionId}`;
}

/** The sessions among `sessionIds` that clash with one of her busy blocks. Plain code, before the ranker sees any
 *  candidate (companion.md, section 13). Unknown session ids are left out. */
export async function clashes(sql: QuerySql, memberId: string, sessionIds: string[]): Promise<Set<string>> {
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
export async function isFree(sql: QuerySql, memberId: string, sessionId: string): Promise<boolean> {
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

/** What the companion said to her first, up to `until`, for her own feed. */
export async function spokenUntil(sql: Sql, memberId: string, until: string): Promise<{ id: string; at: string; text: string }[]> {
  return sql<{ id: string; at: string; text: string }[]>`
    select id, at, text from private_moment where member_id = ${memberId} and status <> 'expired' and at <= ${until}`;
}

/** A session's activity id and start, for an event about it. Null when the session is unknown. */
export async function sessionFacts(sql: Sql, sessionId: string): Promise<{ activity: string; start: string; date: string; label: string } | null> {
  const [s] = await sql<{ activity: string; start: string; date: string; label: string }[]>`
    select si.activity, si.start, si.date, t.label from session_instance si join activity_type t on t.id = si.activity where si.id = ${sessionId}`;
  return s ?? null;
}

/** What the companion remembers about her at `now`: the lines for her screen, and the weights plain code reads.
 *  A check-in up to `now` counts too: her activity, and each friend who checked in to the same session. */
export async function recall(sql: QuerySql, memberId: string, now: string): Promise<{ lines: MemoryLine[]; weights: Weights }> {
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

/** Whether she paused the week starting `monday`, and her reason if she gave one. */
export async function readWeekPause(sql: Sql, memberId: string, monday: string): Promise<{ paused: boolean; reason: PauseReason | null }> {
  const [p] = await sql`select 1 from pause where member_id = ${memberId} and week = ${monday}`;
  const [r] = await sql<{ reason: PauseReason }[]>`select reason from private_pause_reason where member_id = ${memberId} and week = ${monday}`;
  return { paused: !!p, reason: p ? (r?.reason ?? null) : null };
}

/** Her reason for the paused week starting `monday`; null clears it ("No reason"). False when that week isn't paused. */
export async function setPauseReason(sql: Sql, memberId: string, monday: string, reason: PauseReason | null, at: string): Promise<boolean> {
  const [paused] = await sql`select 1 from pause where member_id = ${memberId} and week = ${monday}`;
  if (!paused) return false;
  if (reason === null) await sql`delete from private_pause_reason where member_id = ${memberId} and week = ${monday}`;
  else
    await sql`insert into private_pause_reason (member_id, week, reason, at) values (${memberId}, ${monday}, ${reason}, ${at})
      on conflict (member_id, week) do update set reason = excluded.reason, at = excluded.at`;
  return true;
}

/** For the demo reset only: deletes what the app wrote to the private store and keeps the seeded history. */
export async function clearPrivate(sql: Sql): Promise<void> {
  await sql`delete from private_conversation_topic`;
  await sql`delete from private_chat_turn`;
  await sql`delete from private_wellbeing_goal`;
  await sql`delete from private_morning_agenda`;
  for (const t of ["private_moment", "private_answer", "private_memory", "private_action", "private_busy", "private_mandate", "private_pause_reason"]) await sql`delete from ${sql(t)} where source = 'app'`;
  await sql`update private_moment set wording = null where wording is not null`; // the model's words are the app's too
}

// The calling server supplies the member identity and its clock. Neither comes from model output.
export async function readCompanionContext(sql: Sql, memberKey: string, asOf: string, topic: z.infer<typeof WearableTopic>) {
  const day = z.iso.date().parse(asOf);
  const [row] = await sql`select demo_day::text, data_through::text, metrics, slow_week from private_wearable_context join private_wearable_source using (source_id)
    where member_id = ${memberKey} and demo_day <= ${day} order by demo_day desc limit 1`;
  if (!row) return { status: "unavailable" as const };
  const evidence = topic === "slow_week" ? SlowWeek.parse(row.slow_week) : WearableMetrics.parse(row.metrics)[topic];
  return { status: "available" as const, topic, snapshotDay: row.demo_day as string,
    dataThrough: row.data_through as string, evidence };
}

export async function storeWearableContext(tx: postgres.TransactionSql, source: string, demoDay: string,
  throughDay: string, entry: z.infer<typeof WearableEntry>, memberId?: string) {
  const { metrics, slow_week, age_band, device } = entry;
  await tx`insert into private_wearable_source (source_id) values (${source}) on conflict do nothing`;
  await tx`insert into private_wearable_context (source_id, demo_day, data_through, metrics, slow_week, age_band, device)
        values (${source}, ${demoDay}, ${throughDay}, ${tx.json(metrics)}, ${tx.json(slow_week)}, ${age_band}, ${device})
        on conflict (source_id, demo_day) do update set data_through = excluded.data_through,
        metrics = excluded.metrics, slow_week = excluded.slow_week, age_band = excluded.age_band, device = excluded.device`;
  if (memberId) {
    const assigned = await tx`update private_wearable_source set member_id = ${memberId}
      where source_id = ${source} and (member_id is null or member_id = ${memberId}) returning 1`;
    if (!assigned.length) throw new Error("Source already belongs to a different member");
  }
}

// Read only the member's observed days available at this point in the demo.
export async function walkingObservations(sql: Sql, member: string, today: string): Promise<WearableDay[]> {
  const rows = await sql`select data_through::text as day, metrics from private_wearable_context
    join private_wearable_source using (source_id) where member_id = ${member}
    and demo_day <= ${today} and data_through = demo_day - 1 order by demo_day desc limit 3`;
  return rows.reverse().flatMap(row => {
    const parsed = WearableMetrics.safeParse(row.metrics);
    return parsed.success ? [{ day: String(row.day), metrics: parsed.data }] : [];
  });
}

export async function walkingCalendar(sql: Sql, member: string, at: string, monday: string, sunday: string) {
  const start = monday + "T00:00:00", end = sunday + "T23:59:59";
  return sql<{ starts: string; ends: string }[]>`
    select starts_at as starts, ends_at as ends from private_busy where member_id = ${member}
      and starts_at <= ${end} and ends_at > ${start}
    union all
    select s.date || 'T' || s.start || ':00',
      to_char((s.date || ' ' || s.start)::timestamp + make_interval(mins => s.duration_min), 'YYYY-MM-DD"T"HH24:MI:SS')
    from booking b join session_instance s on s.id = b.session_id
    where b.member_id = ${member} and b.created_at <= ${at} and s.date::date between (${monday}::date - 1) and ${sunday}::date`;
}
