// Her session list for a day (spec 2, the ranker; companion.md, section 13). Plain code builds the candidates and
// their fixed order; the model only reorders them and words the reasons, through rankSessions and its guard.
//   1. Her plan: an activity in her approved plan (or, without one, one marked suitable), never past this week's dose.
//   2. Her care level: "talk to a doctor" lists nothing; "ease off" lists low-intensity sessions only.
//   3. Availability: not started yet, a spot left, and free in her calendar (clashes()).
//   4. Her memory: no activity or hour at -0.5 or lower (memoryAllows()).
//   Fixed order: friends going (sharing on, not incognito), then friends she likes going with, then spots left, then time.
// It reaches the private store, so only her own routes may import it. Owner: ai (spec 2).
import type { QuerySql, Sql } from "@base/db";
import type { Provider } from "@base/core";
import type { CareLevel, SessionList } from "@base/shared";
import { rankSessions, type Candidate } from "./move-together-ai.ts";
import { friendWeight, memoryAllows } from "./move-together-memory.ts";
import { clashes, latestCare, recall, stricter } from "./move-together-private.ts";
import { say } from "./move-together-words.ts";

type SessionChoice = SessionList["items"][number];

type Row = {
  id: string; pattern_id: string | null; club_id: string | null; activity: string; name: string; area: string; date: string;
  start: string; duration_min: number; price_eur: string; spots_left: number; created_by: string | null;
  label: string; intensity: string; suitable: boolean; in_plan: boolean | null;
  friend_ids: string[]; friend_names: string[];
};

/** Monday of the week holding this day. */
const monday = (date: string): string => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};

/** "Marc is going", "Marc and Léa are going": names only, never a reason. */
export function friendsLine(names: string[]): string | null {
  if (names.length === 0) return null;
  if (names.length === 1) return say("oneFriendGoing", { friend: names[0]! });
  return say("friendsGoing", { friends: `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` });
}

/** The candidates for her on `date`, filtered and in the fixed order, each with what the list shows beside it. */
export async function candidatesFor(sql: QuerySql, memberId: string, date: string, now: string,
  { releasing, spokenCare = "carry_on" }: { releasing?: string; spokenCare?: CareLevel } = {}) {
  const empty = { candidates: [] as (Candidate & { friendIds: string[]; friendNames: string[]; reason: string | null; label: string })[], planText: "" };
  const care = stricter(spokenCare, await latestCare(sql, memberId, now));
  if (care === "see_doctor") return empty;

  const [plan] = await sql<{ weekly_dose: number; limits: string[]; activity_types: { activityId: string; label?: string; reason?: string }[] }[]>`
    select weekly_dose, limits, activity_types from plan where member_id = ${memberId} and status = 'approved'`;
  if (plan) {
    const from = monday(date);
    const [{ n }] = await sql<{ n: number }[]>`
      select count(*)::int as n from booking b join session_instance w on w.id = b.session_id
      where b.member_id = ${memberId} and b.created_at <= ${now}
        ${releasing ? sql`and b.session_id <> ${releasing}` : sql``} and w.date between ${from} and to_char(${from}::date + 6, 'YYYY-MM-DD')`;
    if (plan.weekly_dose - n <= 0) return empty; // the dose is reached: rest counts too
  }

  const rows = await sql<Row[]>`
    select si.id, si.pattern_id, si.club_id, si.activity, si.name, si.area, si.date, si.start, si.duration_min, si.price_eur,
      si.spots_left - (select count(*) from booking x where x.session_id = si.id)::int as spots_left, si.created_by,
      t.label, t.intensity, t.back_pain_status = 'suitable' as suitable,
      ${plan ? sql`${sql.json(plan.activity_types as never)}::jsonb @> jsonb_build_array(jsonb_build_object('activityId', si.activity))` : sql`null`} as in_plan,
      coalesce(array_agg(u.id order by u.name) filter (where u.id is not null), '{}') as friend_ids,
      coalesce(array_agg(u.name order by u.name) filter (where u.id is not null), '{}') as friend_names
    from session_instance si
    join activity_type t on t.id = si.activity
    left join booking b on b.session_id = si.id and b.member_id <> ${memberId} and b.created_at <= ${now}
      and exists (select 1 from friendship f where (f.a = ${memberId} and f.b = b.member_id) or (f.b = ${memberId} and f.a = b.member_id))
      and exists (select 1 from member fm where fm.id = b.member_id and fm.sharing and not fm.incognito)
    left join app_user u on u.id = b.member_id
    where si.date = ${date} and (si.date || 'T' || si.start || ':00') > ${now}
    group by si.id, t.label, t.intensity, t.back_pain_status`;

  const busy = await clashes(sql, memberId, rows.map((r) => r.id));
  const { weights } = await recall(sql, memberId, now);
  const reasons = new Map((plan?.activity_types ?? []).map((a) => [a.activityId, a.reason ?? null]));
  const kept = rows
    .filter((r) => (plan ? r.in_plan : r.suitable))
    .filter((r) => care !== "ease_off" || r.intensity === "low")
    .filter((r) => r.spots_left > 0 && !busy.has(r.id))
    .filter((r) => memoryAllows(weights, { activity: r.activity, start: r.start }))
    .sort((a, b) =>
      b.friend_ids.length - a.friend_ids.length ||
      friendWeight(weights, b.friend_ids) - friendWeight(weights, a.friend_ids) ||
      b.spots_left - a.spots_left ||
      (a.start < b.start ? -1 : a.start > b.start ? 1 : 0));

  const candidates = kept.map((r) => ({
    id: r.id, patternId: r.pattern_id, clubId: r.club_id, activity: r.activity, name: r.name, area: r.area, date: r.date,
    start: r.start, durationMin: r.duration_min, priceEur: Number(r.price_eur), spotsLeft: r.spots_left, createdBy: r.created_by,
    friendsGoing: r.friend_ids.length, friendIds: r.friend_ids, friendNames: r.friend_names, reason: reasons.get(r.activity) ?? null,
    label: r.label,
  }));
  // What the model reads: her plan's activities, limits and dose, and at ease off that it must stay gentle. No name.
  const planText = plan
    ? [`Activities: ${plan.activity_types.map((a) => a.label ?? a.activityId).join(", ")}`, `Limits: ${plan.limits.join("; ") || "none"}`,
       `Weekly dose: ${plan.weekly_dose}`, ...(care === "ease_off" ? ["Easing off this week: gentle sessions only"] : [])].join("\n")
    : "No approved plan yet: general suggestions";
  return { candidates, planText };
}

/** Rankings already asked for. The phone polls every 2 seconds and a model call can take 8, so the model is asked once
 *  per set of candidates: her, the day, what it reads of her plan (which carries ease off), the sessions in their
 *  fixed order and how many friends go. A poll or a step of the clock that changes none of them reuses the answer.
 *  One container holds it, as it holds the clock. */
const rankings = new Map<string, { ranked: Awaited<ReturnType<typeof rankSessions>>; at: number }>();
export const clearRankings = () => rankings.clear();
/** A fallback (the model failed, was slow, or its answer failed the guard) is reused this long, so a failing gateway
 *  isn't asked again at every poll; then the model is tried again. Real time, not the demo clock. */
export const RETRY_FALLBACK_MS = 60_000;

async function rankOnce(model: Provider, memberId: string, date: string, plan: string, candidates: Candidate[]) {
  const key = JSON.stringify([memberId, date, plan, candidates.map((c) => [c.id, c.friendsGoing])]);
  const kept = rankings.get(key);
  if (kept && (kept.ranked.source === "model" || Date.now() - kept.at < RETRY_FALLBACK_MS)) return kept.ranked;
  const ranked = await rankSessions(model, { plan, candidates });
  rankings.set(key, { ranked, at: Date.now() });
  return ranked;
}

/** What a friend reads about a session in her list ("Friends see: …"): always a fixed sentence, never the model's
 *  words (companion.md, section 12), with no reason and no health word. */
export const sharedLine = (c: { friendNames: string[]; label: string; start: string }): string =>
  friendsLine(c.friendNames) ?? say("sessionAt", { activity: c.label, start: c.start });

/** Her list for `date`: the fixed order, reordered and reasoned by the model when its answer passes the guard. */
export async function sessionsFor(sql: Sql, model: Provider, memberId: string, date: string, now: string): Promise<SessionList> {
  const { candidates, planText } = await candidatesFor(sql, memberId, date, now);
  if (candidates.length === 0) return { date, rankedBy: "fallback", items: [] };
  // The model sees the sessions and how many friends go, never who they are.
  // rankSessions sends the model only the fields its forModel lists: no friend, no reason, no member id.
  const ranked = await rankOnce(model, memberId, date, planText, candidates);
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const choice = (c: (typeof candidates)[number], privateReason: string): SessionChoice => {
    const { friendsGoing, friendIds: _i, friendNames, reason: _r, label: _l, ...session } = c;
    return { session, friendsGoing, friendNames, privateReason, sharedReason: sharedLine(c) };
  };
  const fixed = (c: (typeof candidates)[number]) => choice(c, c.reason ?? say("rankFallback"));
  if (ranked.source === "fallback") return { date, rankedBy: "fallback", items: candidates.map(fixed) };
  const seen = new Set(ranked.value.map((i) => i.sessionId));
  const items = [
    ...ranked.value.map((i) => choice(byId.get(i.sessionId)!, i.privateReason)),
    ...candidates.filter((c) => !seen.has(c.id)).map(fixed), // anything the model left out keeps its place at the end
  ];
  return { date, rankedBy: "model", items };
}
