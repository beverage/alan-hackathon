// The private store (packs/move-together/companion.md, section 3): her wearable data, the companion's moments and
// memory, her feeling scores and her answers. The only module that reads or writes the private_* tables.
// Who may import it: the member's own routes (app/api/members/[id]/...) and the demo reset. Nothing a friend, a club
// screen or a clinician page reaches may import it, directly or through another module: test/move-together.test.ts
// walks the imports to check. Today it lives on the server, beside the rest, because the data is made up.
// Never write "everything stays on the device": the model runs in the cloud through the gateway.
import type { Sql } from "@base/db";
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
] as const;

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
