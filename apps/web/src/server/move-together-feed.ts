// The feed (companion.md, section 7), built at read time from bookings, check-ins, pauses, the ledger, invitations and
// what the companion said. Nothing is stored twice. Each query returns only what this member may see: a friend with
// sharing off or in incognito shows nothing, a pause never carries a reason, and her Berries and companion lines are
// hers alone. Only the member's own feed route may import this: it reads the private store. Owner: game.
import type { Sql } from "@base/db";
import type { Feed, FeedItem } from "@base/shared";
import { invitationVisible } from "./move-together-invitations.ts";
import { spokenUntil } from "./move-together-private.ts";
import { dayName } from "./move-together-stub.ts";
import { say } from "./move-together-words.ts";

const LIMIT = 50;
const WEEKDAYS: Record<string, string> = {
  mon: "Mondays", tue: "Tuesdays", wed: "Wednesdays", thu: "Thursdays", fri: "Fridays", sat: "Saturdays", sun: "Sundays",
};
type Ledger = { id: string; at: string; kind: string; multiplier: string; amount: number };

function berries(r: Ledger): FeedItem | null {
  if (r.amount === 0) return null; // beyond the dose: nothing earned, nothing to say
  const item = { id: `fd-le-${r.id}`, at: r.at, audience: "member" as const };
  const amount = r.amount;
  if (r.kind === "plan_done") return { ...item, kind: "plan_done", text: say("feedPlanDone", { amount }) };
  if (r.kind === "spend") return { ...item, kind: "berries", text: say("feedSpent", { amount: -amount }) };
  const why =
    r.kind === "session" ? say("berriesAlone")
    : r.kind === "answer" ? say("berriesAnswer")
    : r.kind === "together" ? say("berriesTogether", { multiplier: Number(r.multiplier).toFixed(1) })
    : null;
  return { ...item, kind: "berries", text: why ? say("feedBerries", { amount, why }) : say("feedBerriesPlain", { amount }) };
}

/** Her feed at `now`, newest first. Null when there is no such member. */
export async function feed(sql: Sql, me: string, now: string): Promise<Feed | null> {
  const [member] = await sql`select 1 from member where id = ${me}`;
  if (!member) return null;
  // Her friends who share right now: the only ones whose events she may see.
  const friends = sql`select fm.id, u.name from friendship f
    join member fm on fm.id = case when f.a = ${me} then f.b else f.a end join app_user u on u.id = fm.id
    where ${me} in (f.a, f.b) and fm.sharing and not fm.incognito`;
  const session = sql`join session_instance si on si.id = x.session_id join activity_type t on t.id = si.activity`;

  const [booked, checkedIn, together, paused, ledger, invited, spoken, added, joined] = await Promise.all([
    sql<{ id: string; session_id: string; at: string; friend: string; activity_id: string; club: string; activity: string; area: string; date: string; start: string }[]>`
      select x.id, x.session_id, x.created_at as at, fr.name as friend, si.activity as activity_id, si.name as club, t.label as activity, si.area, si.date, si.start
      from booking x join (${friends}) fr on fr.id = x.member_id ${session} where x.created_at <= ${now}`,
    // A friend's check-in to a session she wasn't checked in to herself: those are "together" lines.
    sql<{ id: string; session_id: string; at: string; friend: string; activity_id: string; club: string; activity: string; area: string }[]>`
      select x.id, x.session_id, x.at, fr.name as friend, si.activity as activity_id, si.name as club, t.label as activity, si.area
      from check_in x join (${friends}) fr on fr.id = x.member_id ${session}
      where x.shared and x.at <= ${now}
        and not exists (select 1 from check_in mine where mine.member_id = ${me} and mine.session_id = x.session_id)`,
    sql<{ id: string; session_id: string; at: string; friend: string; activity_id: string; club: string; activity: string }[]>`
      select x.id, x.session_id, greatest(x.at, theirs.at) as at, fr.name as friend, si.activity as activity_id, si.name as club, t.label as activity
      from check_in x join check_in theirs on theirs.session_id = x.session_id
      join (${friends}) fr on fr.id = theirs.member_id ${session}
      where x.member_id = ${me} and x.shared and theirs.shared and greatest(x.at, theirs.at) <= ${now}`,
    // A pause shows from its Monday, and it's over the next Monday unless that week is paused too. Hers is one line;
    // a friend's is a line for the pair.
    sql<{ member_id: string; week: string; next: string; next_paused: boolean; friend: string | null }[]>`
      select p.member_id, p.week, n.next, fr.name as friend,
        exists (select 1 from pause q where q.member_id = p.member_id and q.week = n.next) as next_paused
      from pause p cross join lateral (select to_char(p.week::date + 7, 'YYYY-MM-DD') as next) n
      left join (${friends}) fr on fr.id = p.member_id
      where (p.member_id = ${me} or fr.id is not null) and p.week || 'T00:00:00' <= ${now}`,
    sql<Ledger[]>`select id, at, kind, multiplier, amount from ledger_entry where member_id = ${me} and at <= ${now}`,
    sql<{ id: string; session_id: string; at: string; text: string }[]>`
      select i.id, i.session_id, i.at, i.text from invitation i where i.for_member = ${me} and i.at <> '' and i.at <= ${now}
        and ${invitationVisible(sql, now)}`,
    spokenUntil(sql, me, now),
    // shortcut: members have no location, so everyone counts as near every club; add a home area to narrow it.
    sql<{ id: string; at: string; club: string; activity_id: string; activity: string; weekday: string; start: string; beginner: boolean }[]>`
      select p.id, p.added_at as at, c.name as club, c.activity as activity_id, t.label as activity, p.weekday, p.start, p.beginner
      from session_pattern p join club c on c.id = p.club_id join activity_type t on t.id = c.activity
      where p.added_at is not null and p.added_at <= ${now}`,
    // A newcomer: her own welcome, and a line for each friend who may see her.
    sql<{ id: string; at: string; friend: string | null }[]>`
      select m.id, m.joined_at as at, fr.name as friend from member m left join (${friends}) fr on fr.id = m.id
      where m.joined_at is not null and m.joined_at <= ${now} and (m.id = ${me} or fr.id is not null)`,
  ]);

  const items: FeedItem[] = [
    ...booked.map((r): FeedItem => ({
      id: `fd-bk-${r.id}`, at: r.at, kind: "booked", audience: "friends",
      actorName: r.friend, activityId: r.activity_id, clubName: r.club, sessionId: r.session_id,
      text: say("feedBooked", { friend: r.friend, activity: r.activity, area: r.area, day: dayName(r.date), start: r.start }),
    })),
    ...checkedIn.map((r): FeedItem => ({
      id: `fd-ci-${r.id}`, at: r.at, kind: "checked_in", audience: "friends",
      actorName: r.friend, activityId: r.activity_id, clubName: r.club, sessionId: r.session_id,
      text: say("feedCheckedIn", { friend: r.friend, activity: r.activity, area: r.area }),
    })),
    ...together.map((r): FeedItem => ({
      id: `fd-tg-${r.id}-${r.friend}`, at: r.at, kind: "together", audience: "pair",
      actorName: r.friend, activityId: r.activity_id, clubName: r.club, sessionId: r.session_id,
      text: say("feedTogether", { friend: r.friend, activity: r.activity }),
    })),
    ...paused.map((r): FeedItem =>
      r.member_id === me
        ? { id: `fd-ps-${r.member_id}-${r.week}`, at: `${r.week}T00:00:00`, kind: "streak_paused", audience: "friends", text: say("feedYouPaused") }
        : { id: `fd-ps-${r.member_id}-${r.week}`, at: `${r.week}T00:00:00`, kind: "streak_paused", audience: "pair", text: say("feedPaused", { friend: r.friend! }) },
    ),
    ...paused
      .filter((r) => !r.next_paused && `${r.next}T00:00:00` <= now)
      .map((r): FeedItem =>
        r.member_id === me
          ? { id: `fd-rs-${r.member_id}-${r.next}`, at: `${r.next}T00:00:00`, kind: "streak_resumed", audience: "friends", text: say("feedYouResumed") }
          : { id: `fd-rs-${r.member_id}-${r.next}`, at: `${r.next}T00:00:00`, kind: "streak_resumed", audience: "pair", text: say("feedResumed", { friend: r.friend! }) },
      ),
    ...ledger.map(berries).filter((i): i is FeedItem => i !== null),
    ...invited.map((r): FeedItem => ({ id: `fd-in-${r.id}`, at: r.at, kind: "invitation", audience: "involved", sessionId: r.session_id, text: r.text })),
    ...spoken.map((r): FeedItem => ({ id: `fd-co-${r.id}`, at: r.at, kind: "companion", audience: "member", text: r.text })),
    ...added.map((r): FeedItem => ({
      id: `fd-cl-${r.id}`, at: r.at, kind: "club_session", audience: "nearby",
      clubName: r.club, activityId: r.activity_id,
      text: say(r.beginner ? "feedClubBeginner" : "feedClubAdded", { club: r.club, activity: r.activity, weekday: WEEKDAYS[r.weekday]!, start: r.start }),
    })),
    ...joined.map((r): FeedItem => ({
      id: `fd-nc-${r.id}`, at: r.at, kind: "newcomer", audience: "involved", actorName: r.friend ?? undefined,
      text: r.id === me ? say("feedYouJoined") : say("feedJoined", { friend: r.friend! }),
    })),
  ];
  items.sort((a, b) => b.at.localeCompare(a.at) || a.id.localeCompare(b.id));
  return { memberId: me, now, items: items.slice(0, LIMIT) };
}
