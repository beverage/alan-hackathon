import type { Sql } from "@base/db";
import type { Moment } from "@base/shared";
import { candidatesFor } from "./move-together-sessions.ts";
import { weekOf } from "./move-together-game.ts";
import { weeklyProgress } from "./weekly-progress.ts";
import { companionMember, moments } from "./move-together-companion.ts";
import { dueAgendaPreferences, latestCare, mandateLevel, recall, saveDueAgenda, wellbeingGoals } from "./move-together-private.ts";
import { say } from "./move-together-words.ts";

async function optionsToday(sql: Sql, memberId: string, at: string): Promise<string[]> {
  const day = at.slice(0, 10);
  const { monday } = weekOf(day);
  const [eligible] = await sql`select 1 from plan p where p.member_id = ${memberId} and p.status = 'approved'
    and not (p.rest_days ? lower(to_char(${day}::date, 'Dy')))
    and not exists (select 1 from pause where member_id = p.member_id and week = ${monday})`;
  if (!eligible || await mandateLevel(sql, memberId, "propose") === "never") return [];
  const { candidates } = await candidatesFor(sql, memberId, day, at);
  if (!candidates.length) return [];
  const { weights } = await recall(sql, memberId, at);
  const preference = (s: typeof candidates[number]) => (weights.activity[s.activity] ?? 0) + (weights.hour[s.start] ?? 0);
  // Equal preference keeps the candidate list's existing friend, capacity and time ordering.
  const options = candidates.sort((a, b) => preference(b) - preference(a)).slice(0, 2);
  return [say("agendaOptions"), ...options.map(s => say("agendaOption", { activity: s.label, start: s.start, area: s.area }))];
}

/** Render one member-chosen action at read time so editing or removing it applies to an already delivered agenda. */
export async function wellbeingStep(sql: Sql, memberId: string, at: string): Promise<string | null> {
  const goals = await wellbeingGoals(sql, memberId, at);
  if (!goals.length || goals.some(g => g.doneToday)) return null;
  const open = goals.filter(g => g.completed < g.target);
  if (!open.length || await latestCare(sql, memberId, at) === "see_doctor" || await mandateLevel(sql, memberId, "propose") === "never") return null;
  const alternate = Math.floor(Date.parse(at.slice(0, 10)) / 86400000) % 2 === 0 ? "mental" : "social";
  const chosen = open.find(g => g.kind === alternate) ?? open[0]!;
  const action = chosen.action.toLowerCase().trim();
  if (chosen.kind === "mental" && action === "take a quiet break") return say("agendaMentalGoal");
  if (chosen.kind === "social" && ["reach out to someone", "reconnect with a friend"].includes(action)) return say("agendaSocialGoal");
  return say("agendaReviewGoal", { kind: chosen.kind });
}

export async function morningSummary(sql: Sql, memberId: string, at: string, scheduled = false) {
  const progress = await weeklyProgress(sql, memberId, at);
  const bookings = await sql<{ date: string; start: string; activity: string; area: string }[]>`
    select s.date, s.start, t.label as activity, s.area from booking b
    join session_instance s on s.id = b.session_id join activity_type t on t.id = s.activity
    where b.member_id = ${memberId} and b.created_at <= ${at} and s.date = ${at.slice(0, 10)}
      and s.start >= ${at.slice(11, 16)} order by s.start, s.id`;
  const goal = progress?.personalised ? say("speechGoal", { dose: progress.weeklyDose, done: progress.doneThisWeek }) : say("speechNoGoal");
  const slots = bookings.slice(0, 3).map(s => say("speechSlot", { ...s, day: "Today" }));
  if (bookings.length > slots.length) slots.push(say("agendaMore", { count: bookings.length - slots.length }));
  const options = !slots.length && progress?.personalised && progress.doneThisWeek < progress.weeklyDose
    ? await optionsToday(sql, memberId, at) : [];
  const hasPhysicalAgenda = !!progress?.personalised || bookings.length > 0;
  // Scheduled cards store only the physical summary; the member screen fills the private goal when she opens it.
  const step = scheduled && hasPhysicalAgenda ? null : await wellbeingStep(sql, memberId, at);
  const lines = [goal, ...(slots.length ? slots : [say("speechNothingBookedToday")]), ...options];
  if (step && !scheduled) lines.push(step);
  return { useful: hasPhysicalAgenda || !!step, text: lines.join("\n") };
}

/** A request to see the agenda once leaves its recurrence alone. Only explicit commands change it. */
export function agendaCommand(text: string): string | null | undefined {
  if (/^(?:please )?(?:stop|disable|cancel|turn off) (?:my |the |daily )?morning (?:agenda|briefing)s?[.!]?$/.test(text)) return null;
  const on = text.match(/^(?:please )?(?:enable|turn on|send me) (?:my |a |the |daily )?morning (?:agenda|briefing)s?(?: (?:every day|daily))?(?: at ((?:[01]?\d|2[0-3]):[0-5]\d))?[.!]?$/);
  return on ? (on[1]?.padStart(5, "0") ?? "09:00") : undefined;
}

export async function dueMorningAgendas(sql: Sql, from: string, to: string) {
  const day = to.slice(0, 10);
  if (to.slice(11, 16) >= "12:00") return; // never deliver a missed morning summary in the afternoon
  for (const { member_id, at } of await dueAgendaPreferences(sql, from, to)) {
    if (await latestCare(sql, member_id, to) === "see_doctor" || await mandateLevel(sql, member_id, "propose") === "never") continue;
    const member = await companionMember(sql, member_id, to);
    if (moments(member, to)) continue;
    const summary = await morningSummary(sql, member_id, to, true);
    if (!summary.useful) continue;
    const card: Moment = {
      id: `morning-agenda/${member_id}/${day}`, memberId: member_id, kind: "tomorrow", at, text: summary.text,
      session: null, friendName: null, action: null, replaces: null, words: false, feeling: false,
      choices: [{ id: "ok", label: "Got it" }, { id: "turn_off", label: "Turn off morning agendas" }],
    };
    if (moments({ ...member, due: [...member.due, card] }, to)?.id === card.id) await saveDueAgenda(sql, card);
  }
}
