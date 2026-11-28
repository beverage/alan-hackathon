// Seed skeleton: the demo's people, the timetable and Sophie's plan. Safe to run twice.
// T2 (thryve-plan.md) extends it: load data/move-together/derived.json when it exists, else a made-up fixture with the
// same shape, then compute streaks, pauses and Berries with the app's own functions. Never type them in.
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { seedAcceptedOffers } from "../../apps/web/src/server/move-together-private.ts";
import type { Sql } from "../../db/client.ts";

const here = dirname(fileURLToPath(import.meta.url));

type Timetable = {
  activity_types: { id: string; label: string; intensity: string; back_pain_status: string; note?: string }[];
  clubs: {
    id: string;
    name: string;
    activity: string;
    area: string;
    lat: number;
    lng: number;
    price_tier: string;
    price_eur: number;
    elite: boolean;
    beginner_friendly: boolean;
    notes?: string;
    sessions: { id: string; weekday: string; start: string; duration_min: number; spots_left: number; added_at?: string; beginner?: boolean }[];
  }[];
};

/** Check-ins before the demo week (fixtures/history.json): made up, with the data's shape. */
type History = { acceptedOffers: Parameters<typeof seedAcceptedOffers>[1]; checkIns: { memberId: string; sessionId: string; at: string }[] };

type ScriptedBooking = { memberId: string; sessionId: string; createdAt: string; source: "app" | "history" };

type ScriptedMoment = {
  id: string; memberId: string; kind: string; at: string; text: string; session: { id: string } | null;
  friendName: string | null; action: string | null; replaces: { id: string; friendName: string | null } | null;
  choices: { id: string; label: string }[]; feeling: boolean; words: boolean;
};

/** Made-up people: the screens' names, never a dataset id. */
export const people = [
  { id: "sophie", name: "Sophie", role: "member", code: "482193" },
  { id: "marc", name: "Marc", role: "member", code: "315770" },
  { id: "lea", name: "Léa", role: "member", code: "604218" },
  // A newcomer: she joins on the Thursday of the demo week. No friend yet: someone adds her in the app (code or QR),
  // and from then on that friend's feed says she joined.
  { id: "nadia", name: "Nadia", role: "member", code: "527046", joinedAt: "2026-12-03T18:00:00" },
  { id: "claire", name: "Claire M.", role: "clinician", code: "900001" },
] as const;

export const friendships = [
  { a: "marc", b: "sophie", since: "2026-09-14" },
  { a: "lea", b: "sophie", since: "2026-09-21" },
];

/** The demo week, Monday to Sunday. The demo day is Wednesday 2 December 2026. */
export const demoWeek = ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"];
const weekdays = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"];

/** The week after, for demo steps 4 and 5 (companion.md, section 8): its sessions and the calendar. */
export const nextWeek = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];

/** The third week, for the stage script's week 3 (demo-script.md): Léa back, the refusal, the doctor line. */
export const thirdWeek = ["2026-12-14", "2026-12-15", "2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"];

/** Made-up calendars (companion.md, section 13), the same each week. Nothing is read from a real calendar. They leave
 *  every session of the demo free: Wednesday's 12:30 Pilates for Sophie and Marc, Thursday's 14:30 swim with Marc,
 *  Friday's 17:00 Pilates with Léa, Léa's Saturday walk. Sophie's Wednesday meeting hides the 14:00 yoga, so the
 *  filter shows. Labels are only ever shown to their owner, and carry no health word. */
export const busyWeek: { member: string; days: string[]; from: string; to: string; label: string }[] = [
  { member: "sophie", days: ["mon", "tue", "wed", "thu", "fri"], from: "09:00", to: "12:00", label: "Work" },
  { member: "sophie", days: ["mon", "tue", "fri"], from: "13:30", to: "16:30", label: "Work" },
  { member: "sophie", days: ["wed"], from: "14:00", to: "16:00", label: "Team meeting" },
  { member: "sophie", days: ["tue"], from: "18:30", to: "21:00", label: "Dinner with friends" },
  { member: "marc", days: ["mon", "tue", "wed", "thu", "fri"], from: "08:30", to: "12:15", label: "Work" },
  { member: "marc", days: ["mon", "tue", "wed", "fri"], from: "13:45", to: "18:30", label: "Work" },
  { member: "lea", days: ["tue", "thu"], from: "10:00", to: "12:00", label: "Choir" },
  { member: "lea", days: ["wed"], from: "15:00", to: "18:00", label: "Grandchildren" },
];

export async function seed(sql: Sql): Promise<void> {
  const history = JSON.parse(await readFile(join(here, "fixtures/history.json"), "utf8")) as History;
  const timetable = JSON.parse(await readFile(join(here, "fixtures/timetable.json"), "utf8")) as Timetable;
  const plan = JSON.parse(await readFile(join(here, "fixtures/plan.json"), "utf8")) as {
    id: string;
    memberId: string;
    status: string;
    limits: string[];
    weeklyDose: number;
    activityTypes: unknown[];
    restDays: string[];
    approvedBy: string | null;
    approvedAt: string | null;
  };

  for (const p of people) {
    const user = { id: p.id, name: p.name, role: p.role === "clinician" ? "staff" : "member" };
    await sql`insert into app_user ${sql(user)} on conflict (id) do update set name = excluded.name, role = excluded.role`;
    const joinedAt = "joinedAt" in p ? p.joinedAt : null;
    await sql`insert into member (id, role, code, joined_at) values (${p.id}, ${p.role}, ${p.code}, ${joinedAt})
      on conflict (id) do update set role = excluded.role, code = excluded.code, joined_at = excluded.joined_at`;
  }
  for (const f of friendships) {
    await sql`insert into friendship ${sql(f)} on conflict do nothing`;
    await sql`insert into pair_streak (a, b) values (${f.a}, ${f.b}) on conflict do nothing`;
  }

  // Columns named one by one: the timetable may grow fields the tables don't have.
  for (const t of timetable.activity_types) {
    const row = { id: t.id, label: t.label, intensity: t.intensity, back_pain_status: t.back_pain_status, note: t.note ?? null };
    await sql`insert into activity_type ${sql(row)} on conflict (id) do update set label = excluded.label,
      intensity = excluded.intensity, back_pain_status = excluded.back_pain_status, note = excluded.note`;
  }
  for (const [i, c] of timetable.clubs.entries()) {
    const { sessions } = c;
    // The demo club's sticker reads 731904 (fixtures/projector.json); the others get a fixed made-up code.
    const checkin_code = c.id === "c08" ? "731904" : String(100000 + i * 37_181).slice(0, 6);
    const club = {
      id: c.id,
      name: c.name,
      activity: c.activity,
      area: c.area,
      lat: c.lat,
      lng: c.lng,
      price_tier: c.price_tier,
      price_eur: c.price_eur,
      elite: c.elite,
      beginner_friendly: c.beginner_friendly,
      notes: c.notes ?? null,
      checkin_code,
    };
    await sql`insert into club ${sql(club)} on conflict (id) do update set name = excluded.name, area = excluded.area,
      price_eur = excluded.price_eur, notes = excluded.notes, checkin_code = excluded.checkin_code`;
    for (const s of sessions) {
      const pattern = { id: s.id, club_id: c.id, weekday: s.weekday, start: s.start, duration_min: s.duration_min, spots_left: s.spots_left,
        added_at: s.added_at ?? null, beginner: s.beginner ?? false };
      await sql`insert into session_pattern ${sql(pattern)} on conflict (id) do update set
        weekday = excluded.weekday, start = excluded.start, duration_min = excluded.duration_min, spots_left = excluded.spots_left,
        added_at = excluded.added_at, beginner = excluded.beginner`;
      // The demo week and the two after (steps 4 and 5 of companion.md, section 8, happen on 8 and 9 December), and the
      // past sessions the history checks in to.
      const past = history.checkIns.map((h) => h.sessionId.split("@")).filter(([p]) => p === s.id).map(([, d]) => d!);
      for (const date of new Set([...[demoWeek, nextWeek, thirdWeek].map((w) => w[weekdays.indexOf(s.weekday)]!), ...past])) {
      const instance = {
        id: `${s.id}@${date}`,
        pattern_id: s.id,
        club_id: club.id,
        activity: club.activity,
        name: club.name,
        area: club.area,
        date,
        start: s.start,
        duration_min: s.duration_min,
        price_eur: club.price_eur,
        spots_left: s.spots_left,
      };
      await sql`insert into session_instance ${sql(instance)} on conflict (id) do nothing`;
      }
    }
  }

  await sql`insert into plan (id, member_id, status, limits, weekly_dose, activity_types, rest_days, approved_by, approved_at)
    values (${plan.id}, ${plan.memberId}, ${plan.status}, ${sql.json(plan.limits)}, ${plan.weeklyDose},
      ${sql.json(plan.activityTypes as never)}, ${sql.json(plan.restDays)}, ${plan.approvedBy}, ${plan.approvedAt})
    on conflict (id) do nothing`;

  // The demo's bookings, scripted (companion.md, section 8): Marc at Wednesday's Pilates, Thursday's swim, Léa back on
  // Friday, her Saturday walk, Marc at the next Wednesday's. Sophie's own Thursday swim is an app row, since the
  // companion may free it (unbook frees app rows only); the demo reset puts it back from the same file.
  const bookings = JSON.parse(await readFile(join(here, "fixtures/demo-bookings.json"), "utf8")) as ScriptedBooking[];
  for (const b of bookings)
    await sql`insert into booking (id, member_id, session_id, created_at, source)
      values (${`bk-${b.memberId}-${b.sessionId}`}, ${b.memberId}, ${b.sessionId}, ${b.createdAt}, ${b.source})
      on conflict (member_id, session_id) do nothing`;

  // The history before the demo week: a booking and a check-in for each, so streaks come out of the same tables the
  // app writes (saveStreaks() at the reset, at each clock step, and when the server starts).
  for (const h of history.checkIns) {
    await sql`insert into booking (id, member_id, session_id, created_at, source)
      values (${`bk-${h.memberId}-${h.sessionId}`}, ${h.memberId}, ${h.sessionId}, ${h.at}, 'history')
      on conflict (member_id, session_id) do nothing`;
    await sql`insert into check_in (id, member_id, session_id, at, method, source, shared)
      values (${`ci-${h.memberId}-${h.sessionId}`}, ${h.memberId}, ${h.sessionId}, ${h.at}, 'history', 'history', true)
      on conflict (member_id, session_id) do nothing`;
  }

  // Her calendar, in the private store. History, so the demo reset keeps it.
  for (const b of busyWeek)
    for (const week of [demoWeek, nextWeek, thirdWeek])
      for (const d of b.days) {
        const date = week[weekdays.indexOf(d)]!;
        const row = {
          id: `busy-${b.member}-${date}-${b.from.replace(":", "")}`,
          member_id: b.member,
          starts_at: `${date}T${b.from}:00`,
          ends_at: `${date}T${b.to}:00`,
          label: b.label,
          source: "history",
        };
        await sql`insert into private_busy ${sql(row)} on conflict (id) do update set
          starts_at = excluded.starts_at, ends_at = excluded.ends_at, label = excluded.label`;
      }

  await seedMomentFixtures(sql, false);
  await seedAcceptedOffers(sql, history.acceptedOffers);
}

/** Unit and route tests can opt into the scripted cards to exercise individual responses in isolation. */
export async function seedMomentFixtures(sql: Sql, scripted: boolean) {
  const moments = JSON.parse(await readFile(join(here, "fixtures/moments.json"), "utf8")) as { moment: ScriptedMoment }[];
  const byName = (name: string | null) => (name ? (people.find((p) => p.name === name)?.id ?? null) : null);
  for (const { moment: m } of moments) {
    if (!scripted && m.kind !== "slow_start") continue;
    const row = {
      id: m.id,
      member_id: m.memberId,
      kind: m.kind,
      at: m.at,
      text: m.text,
      session_id: m.session?.id ?? null,
      friend_id: byName(m.friendName),
      action: m.action,
      replaces_session_id: m.replaces?.id ?? null,
      replaces_friend_id: byName(m.replaces?.friendName ?? null),
      choices: sql.json(m.choices),
      feeling: m.feeling,
      words: m.words,
      source: "history",
    };
    await sql`insert into private_moment ${sql(row)} on conflict (id) do update set kind = excluded.kind, at = excluded.at,
      text = excluded.text, session_id = excluded.session_id, friend_id = excluded.friend_id, action = excluded.action,
      replaces_session_id = excluded.replaces_session_id, replaces_friend_id = excluded.replaces_friend_id,
      choices = excluded.choices, feeling = excluded.feeling, words = excluded.words`;
  }

}
