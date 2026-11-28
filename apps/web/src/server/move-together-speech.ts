import { createHash } from "node:crypto";
import { now, type Provider } from "@base/core";
import type { Sql } from "@base/db";
import type { SayResult } from "@base/shared";
import { demoLabHistory, walkingRequest, walkingPreview } from "./walking-twin.ts";
import { topicsIn, wearableAnswer } from "./companion-context.ts";
import { readingResult, receiptResult, remainingGoal, sessionPrices } from "./mo-chat-tools.ts";
import { runMoChat, type MoReadTool } from "./mo-chat.ts";
import { readIntent } from "./move-together-ai.ts";
import { act, actPauseWeek, refuse } from "./move-together-act.ts";
import { moveBooking } from "./move-together-reschedule.ts";
import { agendaCommand, morningSummary } from "./morning-agenda.ts";
import { wellbeingSpeech } from "./wellbeing-goals.ts";
import { sharingFriends } from "./move-together-friends.ts";
import { weeklyProgress } from "./weekly-progress.ts";
import { weekOf } from "./move-together-game.ts";
import { chatHistory, saveConversationSummary, saveChatTurn, coachingContext, keepCoachingContext, morningAgendaTime, setMorningAgenda, latestCare, mandateLevel, recall, remember, stricter } from "./move-together-private.ts";
import { candidatesFor, friendsLine } from "./move-together-sessions.ts";
import { dayName, refusalText } from "./move-together-stub.ts";
import { careLevel, say } from "./move-together-words.ts";

type Activity = { id: string; label: string };
const days = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const aliases: Record<string, string[]> = {
  running_intensive: ["interval run", "intervals"], running_moderate: ["easy run"],
  swimming: ["swim"], walking: ["walk"], nordic_walking: ["nordic walk"],
};
const clean = (s: string) => s.toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ").trim();
const escaped = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function names(activity: Activity) {
  return [activity.label.toLowerCase(), ...(aliases[activity.id] ?? [])];
}

function namedActivity(words: string, activities: Activity[]) {
  return activities.flatMap(activity => names(activity).map(name => ({ name, activity })))
    .sort((a, b) => b.name.length - a.name.length)
    .find(({ name }) => new RegExp(`\\b${escaped(name)}\\b`).test(words))?.activity;
}

const timePattern = "(?:[01]?\\d|2[0-3]):[0-5]\\d";
const whenPattern = `(?:\\d{4}-\\d{2}-\\d{2}|today|tomorrow|${days.join("|")})`;

/** A mutation requires the entire utterance to be an affirmative command naming exactly one activity.
 * Modifiers we cannot honour (negation, conditions, a second activity, another person) never disappear. */
export function bookingCommand(words: string, activities: Activity[]) {
  const command = clean(words).match(/^(?:(?:can|could|would) you )?(?:please )?(?:book|reserve) (?:me )?(?:the |a )?(.+?)[?!.]?$/);
  if (!command) return null;
  for (const activity of activities) {
    const match = command[1]!.match(new RegExp(`^(?:${names(activity).map(escaped).join("|")})(?: (?:class|session))?(?: (?:on )?(${whenPattern}))?(?: at (${timePattern}))?(?: at "([^"]+)")?(?: please)?$`));
    if (match) return { activity, day: match[1], start: match[2]?.padStart(5, "0"), venue: match[3] };
  }
  return null;
}

function dateRange(today: string, day: string | undefined, words: string) {
  const d = new Date(today + "T12:00:00Z");
  const after = (offset: number) => new Date(d.getTime() + offset * 86400000).toISOString().slice(0, 10);
  if (day?.includes("-")) return { from: day, to: day };
  if (words.includes("next week")) {
    const next = weekOf(after(7));
    if (!day) return { from: next.monday, to: next.sunday };
    const offset = (days.indexOf(day) + 6) % 7;
    const date = new Date(new Date(next.monday + "T12:00:00Z").getTime() + offset * 86400000).toISOString().slice(0, 10);
    return { from: date, to: date };
  }
  if (!day) return { from: today, to: words.includes("this week") ? weekOf(today).sunday : after(6) };
  const offset = day === "today" ? 0 : day === "tomorrow" ? 1 : (days.indexOf(day) - d.getUTCDay() + 7) % 7;
  const date = after(offset === 0 && words.includes(`next ${day}`) ? 7 : offset);
  return { from: date, to: date };
}

type Slot = { date: string; start: string; label: string; area: string; friendNames?: string[] };
const list = (rows: Slot[]) => rows.slice(0, 5).map(r =>
  [say("speechSlot", { day: dayName(r.date), date: r.date, start: r.start, activity: r.label, area: r.area }), friendsLine(r.friendNames ?? [])].filter(Boolean).join(". ")).join("\n");

type BookingOption = Slot & { id: string; name: string };
type Offer = { id: string; line: string };

const ordinalWords = ["first", "second", "third", "fourth", "fifth"];
function ordinal(words: string) {
  const match = words.match(/\b(first|second|third|fourth|fifth|[1-5](?:st|nd|rd|th))\b/);
  return match ? (/^\d/.test(match[1]!) ? Number(match[1]![0]) - 1 : ordinalWords.indexOf(match[1]!)) : -1;
}


function chooseBooking(eligible: BookingOption[], matches: BookingOption[], offers: Offer[]) {
  const commands = eligible.map(c => say("speechCommand", {
    activity: c.label, date: c.date, start: c.start, venue: c.name,
  }));
  const ambiguous = eligible.some(c => c.name.includes('"') || matches.filter(other =>
    c.date === other.date && c.start === other.start && clean(c.name) === clean(other.name)).length > 1);
  if (ambiguous)
    return say("speechChooseOnScreen");
  eligible.slice(0, 5).forEach((row, i) => offers.push({ id: row.id, line: commands[i]! }));
  return say("speechChoose", { options: commands.slice(0, 5).join("\n") });
}

/** Booking interest is a read. Offer eligible sessions; only a separate affirmative command can reserve one. */
async function bookingOptions(sql: Sql, memberId: string, activity: Activity, words: string, at: string, care: SayResult["level"], offers: Offer[]) {
  if (await mandateLevel(sql, memberId, "book") === "never") return refusalText("mandate_never", activity.label);
  const day = words.match(new RegExp(`\\b(${whenPattern})\\b`))?.[1];
  const range = dateRange(at.slice(0, 10), day, words);
  const start = words.match(new RegExp(`\\bat (${timePattern})\\b`))?.[1]?.padStart(5, "0");
  const matches = await sql<(BookingOption & {id: string})[]>`select si.id, si.date, si.start, si.name, si.area, t.label
    from session_instance si join activity_type t on t.id = si.activity
    where si.activity = ${activity.id} and si.date between ${range.from} and ${range.to}
      and si.date || 'T' || si.start > ${at.slice(0, 16)} ${start ? sql`and si.start = ${start}` : sql``}
    order by si.date, si.start, si.id`;
  const ids = new Set(matches.map(slot => slot.id));
  const eligible: BookingOption[] = [];
  for (const date of new Set(matches.map(slot => slot.date))) {
    const { candidates } = await candidatesFor(sql, memberId, date, at, { spokenCare: care });
    eligible.push(...candidates.filter(slot => ids.has(slot.id)));
    if (eligible.length >= 5) break;
  }
  return eligible.length ? chooseBooking(eligible, matches, offers) : say("speechNoActivitySlots", { activity: activity.label });
}

/** Only selects read-only help. Commands, negation and wearable questions keep their own routes. */
function coachingTopic(words: string) {
  if (/\b(?:book|reserve|invite|remove|cancel|reschedule|remember|goal|don't|do not|not feeling|not lonely)\b/.test(words) || topicsIn(words).length) return null;
  if (/\b(?:lonely|lonesome|social (?:health|wellbeing)|(?:feel|feeling) (?:isolated|disconnected)|(?:connect|reconnect|catch up) with (?:a |my |an? old )?(?:someone|friends?|people))\b/.test(words)) return "social";
  if (/\b(?:mental (?:health|wellbeing)|(?:feel|feeling|i'm) (?:really |a bit )?(?:stressed|overwhelmed)|(?:relax|unwind|quiet break|clear my head|take a breather))\b/.test(words)) return "mental";
  if (/\b(?:physical (?:health|wellbeing)|(?:get|do|some|more) (?:some |more )?exercise|(?:get|be|stay) (?:more )?active|move more|get moving|fit in a workout)\b/.test(words)) return "physical";
  if (/\b(?:(?:help|improve|support) (?:me feel better|my (?:health|wellbeing))|what can i do for my health|what (?:can|should) i do today)\b/.test(words)) return "choose";
  return null;
}

/** The explicit request service. Only the member route may call it. */
export async function answerSpeech(sql: Sql | null, memberId: string, text: string, model: () => Provider): Promise<SayResult | null> {
  const at = now();
  const history = sql ? await chatHistory(sql, memberId, at) : [];
  const offers: Offer[] = [];
  const evidence = { listed: false, localReadings: false };
  const result = await answerTurn(sql, memberId, text, model, at, history, offers, evidence);
  if (sql && result) {
    const shown = offers.filter(o => result.message.includes(o.line))
      .sort((a, b) => result.message.indexOf(a.line) - result.message.indexOf(b.line));
    await saveChatTurn(sql, memberId, at, text, result.message, shown.length || evidence.listed ? [...new Set(shown.map(o => o.id))] : null, evidence.localReadings);
  }
  return result;
}

async function answerTurn(sql: Sql | null, memberId: string, text: string, model: () => Provider, at: string,
  history: Awaited<ReturnType<typeof chatHistory>>, offers: Offer[], evidence: {listed: boolean; localReadings: boolean}): Promise<SayResult | null> {
  const words = clean(text);
  const reading = careLevel({ words, feelings: [], read: null });
  const [profile] = sql ? await sql<{ name: string }[]>`select u.name from member m join app_user u on u.id = m.id where m.id = ${memberId}` : [];
  if (sql && !profile) return null;
  const followDay = words.match(new RegExp(`^(?:(?:and )?what about |how about |and |on )?(${whenPattern})[?!.,]*$`))?.[1];
  const confirmPrevious = words.match(new RegExp(`^(?:please )?(?:book|reserve) (?:it|that one|that session) (?:on )?(${whenPattern}) at (${timePattern})[.?!]?$`));
  const followUp = !!confirmPrevious || !!followDay || /^(?:(?:and |okay,? )?(?:anything else|what else(?: can i (?:do|try))?|(?:can (?:you|i) (?:suggest|try) )?(?:another|a different) (?:one|idea|option)|tell me more))[?!.,]*$/.test(words);
  const previous = sql ? await coachingContext(sql, memberId, at, followUp) : null;
  const care = sql ? stricter(reading, await latestCare(sql, memberId, at)) : reading;
  const state = { at, reading, care, previous, followDay, followUp, offers, evidence };
  // Care decisions and explicit requests to change member data remain authoritative.
  // A model tool receives no executable text; it selects only a read operation.
  if (care === "see_doctor") return groundedSpeech(sql, memberId, text, model, state, true);
  const question = words.replace(/^(?:(?:hey|hi|okay|ok)[, ]+)?mo[, ]+/, "").replace(/[.!?]+$/, "");
  if (/^(?:(?:do you know|can you tell me|tell me) (?:who i am|my name)|who am i|what(?:'s| is) my name|(?:which|what) (?:member|profile) (?:is selected|am i using)|who are you booking for)$/.test(question)) {
    return { level: care, message: profile ? say("selectedProfile", { name: profile.name }) : say("speechUnavailable"), actions: [], help: [] };
  }
  if (/^(?:(?:can|could|do) you (?:help (?:me )?(?:to )?)?(?:book|reserve)(?: (?:me )?(?:(?:a|an|my) )?(?:class|session|activity|booking|classes|sessions|activities))?(?: for me)?|are you able to (?:book|make a booking)(?: (?:a )?(?:class|session))?)$/.test(question))
    return { level: care, message: profile ? say("bookingHelp", { name: profile.name }) : say("speechUnavailable"), actions: [], help: [] };
  let provider: Provider | undefined;
  try { provider = model(); } catch { /* local actions and facts also work offline */ }
  const lastOffers = history.findLast(turn => turn.offered_ids !== null)?.offered_ids ?? [];
  const index = ordinal(words);
  const explicitOrdinal = /^(?:(?:can|could|would) you )?(?:please )?(?:book|reserve) (?:me )?(?:the )?(?:first|second|third|fourth|fifth|[1-5](?:st|nd|rd|th))(?: one| option| session| class)?(?: please)?[.!?]?$/.test(words);
  if (explicitOrdinal && sql) {
    const id = lastOffers[index];
    const [slot] = id ? await sql<{date: string}[]>`select date from session_instance where id = ${id}` : [];
    if (slot && id) {
      const { candidates } = await candidatesFor(sql, memberId, slot.date, at, { spokenCare: care });
      if (candidates.some(row => row.id === id)) {
        const made = await act(sql, { memberId, action: "book", sessionId: id, origin: "said", herYes: true, care });
        if (made) return { level: care, message: made.line.text, actions: [made.line], help: [] };
      }
    }
    return { level: care, message: "I can’t match that choice to an available session. Which activity should I look up again?", actions: [], help: [] };
  }
  if (protectedRequest(words) || care === "ease_off") {
    // Only the original utterance is eligible to change state. Wait for the transaction before wording its receipt.
    let command = text;
    if (confirmPrevious && sql && previous?.topic === "sessions" && previous.activity_id) {
      const [activity] = await sql<Activity[]>`select id, label from activity_type where id = ${previous.activity_id}`;
      if (activity) command = `Book ${activity.label} on ${confirmPrevious[1]} at ${confirmPrevious[2]}`;
    }
    const confirmed = await groundedSpeech(sql, memberId, command, model, state, true);
    if (!confirmed || !provider || confirmed.help.length) return confirmed;
    const receipt = await runMoChat(provider, { message: text, receipt: true }, async tool => tool === "receipt" ? receiptResult(confirmed, words) : null);
    return receipt?.includes(confirmed.message) ? { ...confirmed, message: receipt } : confirmed;
  }
  const knownActivities = sql ? await sql<Activity[]>`select id, label from activity_type` : [];
  const activity = namedActivity(words, knownActivities) ?? knownActivities.find(a => a.id === previous?.activity_id);
  const prices = async () => {
    if (!sql) return say("speechUnavailable");
    const bookings = index < 0 && /\b(my bookings?|my reservations?|i booked|i.ve booked)\b/.test(words);
    if (index >= lastOffers.length) return "Which listed session do you mean?";
    const ids = index >= 0 ? lastOffers.slice(index, index + 1) : !bookings && !activity ? lastOffers : [];
    return sessionPrices(sql, memberId, at, ids, activity?.id, bookings);
  };
  if (provider) {
    const readTopics = new Set<MoReadTool>();
    const activities = knownActivities;
    const read = async (tool: MoReadTool, friendName?: string) => {
      if (tool === "prices") return prices();
      if (tool === "mental" || tool === "social" || tool === "physical") {
        readTopics.add(tool);
        return { guidance: tool };
      }
      if (tool === "profile") return profile ? say("selectedProfile", { name: profile.name }) : say("speechUnavailable");
      if (tool === "friend_bookings") {
        if (!sql) return say("speechUnavailable");
        const day = words.match(new RegExp(`\\b(${whenPattern})\\b`))?.[1];
        const range = dateRange(at.slice(0, 10), day, words);
        const slots = await sql<Slot[]>`select si.date, si.start, t.label, si.area, array_agg(f.name order by f.name) as "friendNames"
          from (${sharingFriends(sql, memberId)}) f
          join booking b on b.member_id = f.id join session_instance si on si.id = b.session_id
          join activity_type t on t.id = si.activity
          where b.created_at <= ${at} and si.date || 'T' || si.start >= ${at.slice(0, 16)}
          and si.date between ${range.from} and ${range.to}
          ${friendName ? sql`and lower(f.name) = lower(${friendName})` : sql``}
          ${activity ? sql`and si.activity = ${activity.id}` : sql``}
          group by si.id, t.label order by si.date, si.start, si.id limit 5`;
        return slots.length ? list(slots) : say("speechNoSharedBookings");
      }
      if (tool === "activity_history") {
        if (!sql) return say("speechUnavailable");
        const rows = await sql<Slot[]>`select si.date, si.start, t.label, si.area from check_in ci
          join session_instance si on si.id = ci.session_id join activity_type t on t.id = si.activity
          where ci.member_id = ${memberId} and ci.at <= ${at}
          ${words.includes("this week") ? sql`and ci.at >= ${weekOf(at.slice(0, 10)).monday}` : sql``}
          ${activity ? sql`and si.activity = ${activity.id}` : sql``}
          order by ci.at desc, si.id limit 5`;
        return rows.length ? list(rows) : say("speechNoAttendance");
      }
      if (tool === "booking_options") {
        evidence.listed = true;
        if (!sql) return say("speechUnavailable");
        if (!activity) return say("speechWhichActivity");
        readTopics.add("sessions");
        return bookingOptions(sql, memberId, activity, words, at, care, offers);
      }
      if (tool === "wearables" || tool === "walking_preview") evidence.localReadings = true;
      if (tool === "wearables" && sql && topicsIn(words).length !== 1) {
        const labels = { steps: "steps", sleep_minutes: "sleep", resting_hr_bpm: "resting heart rate", slow_week: "slow week" };
        const named = topicsIn(words);
        const topics = named.length ? named : (["steps", "sleep_minutes", "resting_hr_bpm"] as const);
        const readings = await Promise.all(topics.map(topic => wearableAnswer(sql, memberId, at.slice(0, 10), labels[topic])));
        return readings.filter(Boolean).join("\n");
      }
      const question = toolQuestion(tool, words, activity, followDay);
      if (!question) return null;
      readTopics.add(tool);
      if (tool === "memory" && sql && !/\byour preferences?\b/.test(words)) {
        const personalize = /\b(?:recommend\w*|suggest\w*|tailor\w*|personali[sz]\w*|ideas?|should i (?:do|try)|what could i (?:do|try))\b/.test(words)
          && /\b(?:prefer\w*|lik(?:e|es|ed)|enjoy\w*|remember\w*|my tastes?)\b/.test(words);
        return memberPreferences(sql, memberId, at, activities, personalize);
      }
      if (tool === "goals" && sql && /\b(?:how many (?:more|left)|remaining|left to|still need)\b/.test(words)
          && !/\b(?:mental|social|wellbeing)\b/.test(words)) return remainingGoal(sql, memberId, at);
      // Questions are constructed entirely from fixed read-only prefixes and parsed filters.
      const fact = await groundedSpeech(sql, memberId, question, model, {
        ...state, previous: null, followUp: false, followDay: undefined,
      }, false);
      return fact ? readingResult(fact.message) : null;
    };
    const preferences = sql ? (await recall(sql, memberId, at)).lines.filter(line => line.kind !== "answer").map(line => line.text) : [];
    const message = await runMoChat(provider, { message: text, memberName: profile?.name, preferences,
      history: history.map(({question, reply, local_readings}) => ({question, reply: local_readings ? "Device readings were shown privately. Use the wearables tool for a fresh lookup." : reply})), previousTopic: previous?.topic, previousActivity: previous?.activity_id ?? undefined }, read, sql ? {
        get(index) {
          const row = history[index]!;
          return row.summary_key && row.conversation_summary ? {fingerprint: row.summary_key, summary: row.conversation_summary} : null;
        },
        save: (index, checkpoint) => saveConversationSummary(sql, memberId, history[index]!.id, checkpoint.fingerprint, checkpoint.summary),
      } : undefined);
    if (message) {
      if (sql) {
        for (const topic of ["mental", "social", "physical", "sessions"] as const) {
          if (!readTopics.has(topic)) continue;
          await keepCoachingContext(sql, memberId, topic, at, topic === "sessions" ? activity?.id ?? null : null);
          break;
        }
      }
      return { level: care, message, actions: [], help: [] };
    }
  }
  if (/\b(price|prices|cost|costs|expensive|cheapest|how much)\b/.test(words)) return { level: care, message: await prices(), actions: [], help: [] };
  return groundedSpeech(sql, memberId, text, model, state, true);
}

type SpeechState = {
  evidence: { listed: boolean; localReadings: boolean };
  offers: Offer[];
  at: string; reading: SayResult["level"]; care: SayResult["level"];
  previous: Awaited<ReturnType<typeof coachingContext>>; followDay: string | undefined; followUp: boolean;
};

/** Local speech can mention catalog activities and clock times. Only eligible liked catalog IDs may accompany
 * an explicit request to personalize activity ideas; the gateway independently checks the public catalog. */
async function memberPreferences(sql: Sql, memberId: string, at: string, activities: Activity[], personalize: boolean) {
  const { lines } = await recall(sql, memberId, at);
  const preferences = lines.filter(line => line.kind !== "answer");
  if (!preferences.length) return { text: say("speechNoPreferences"), status: "empty" as const };
  const approved = personalize ? await sql<{ id: string }[]>`select t.id from activity_type t where exists (
    select 1 from plan p where p.member_id = ${memberId} and p.status = 'approved'
      and p.activity_types @> jsonb_build_array(jsonb_build_object('activityId', t.id)))` : [];
  const spoken: string[] = [];
  const liked: string[] = [];
  for (const line of preferences) {
    const activity = line.kind === "activity" && activities.find(a => a.id === line.key);
    const standard = activity ? say(line.weight > 0 ? "memoryLikesActivity" : "memoryNotActivity", { activity: activity.label })
      : line.kind === "hour" && /^([01]\d|2[0-3]):[0-5]\d$/.test(line.key)
        ? say(line.weight > 0 ? "memoryGoodHour" : "memoryBadHour", { start: line.key }) : null;
    if (standard && line.text === standard) {
      spoken.push(standard);
      if (activity && line.weight > 0 && approved.some(a => a.id === activity.id)) liked.push(activity.id);
    }
  }
  const summary = spoken.slice(0, 3);
  if (summary.length < preferences.length) summary.push(say("speechMorePreferences"));
  return { text: summary.join(". "), status: "available" as const, activityPreferences: liked.slice(0, 3) };
}

function protectedRequest(words: string) {
  // Includes uncertain, conditional and negated commands. Only the original utterance can reach dispatch.
  const command = words.replace(/^(?:(?:can|could|would) you )?(?:please )?/, "");
  return /^(?:book|reserve|cancel|release|unbook|invite|reschedule|stop|quiet this week|leave me alone)\b/.test(command)
    || /^(?:move my|pause (?:my|this|the) week|(?:disable|enable|turn on|turn off|send me) (?:my |the |a |daily )?morning|(?:set|remove|delete) my (?:mental|social) goal)\b/.test(command)
    || /^(?:remember |i (?:like|love|dislike|don't like|did my|completed my|finished my)\b)/.test(words)
    || /^(?:[01]?\d|2[0-3]):[0-5]\d (?:is (?:always )?a bad time|never works for me)\b/.test(words)
    || /\b(?:diagnos\w*|medication|suicid\w*)\b/.test(words);
}

function toolQuestion(tool: Exclude<MoReadTool, "physical" | "social" | "mental" | "profile" | "activity_history" | "booking_options" | "prices" | "friend_bookings">, words: string, activity: Activity | undefined, followDay: string | undefined): string | null {
  const day = followDay ?? words.match(new RegExp(`\\b(${whenPattern})\\b`))?.[1];
  const upcoming = [words.includes("next week") ? "next week" : words.includes("this week") ? "this week" : "", day].filter(Boolean).join(" ");
  const label = activity?.label ?? "";
  switch (tool) {
    case "receipt": return null; // offered only for a completed member command
    case "identity": return "Who are you?";
    case "help": return "What can you do?";
    case "agenda": return "Good morning";
    case "bookings": return `Show my bookings ${label} ${upcoming}`;
    case "next_booking": return `When is my next session ${label} ${upcoming}?`;
    case "memory": return /\byour preferences?\b/.test(words) ? "What are your preferences?" : "What preferences have you remembered?";
    case "goals": {
      const kind = words.match(/\b(mental|social|wellbeing)\b/)?.[1];
      return kind ? `Show my ${kind} goals` : "What is my weekly goal?";
    }
    case "wearables": return topicsIn(words).length ? `What about my ${topicsIn(words).map(t => ({ steps: "steps", sleep_minutes: "sleep", resting_hr_bpm: "heart rate", slow_week: "slow week" })[t]).join(" and ")}?` : null;
    case "lab_history": return /\b(?:lab|labs|biomarker|bloodwork)\b/.test(words) ? "Show my demo lab history" : null;
    case "walking_preview": return walkingRequest(words) ? words : null;
    case "session_reason":
    case "sessions": {
      const friend = words.match(/\bwith ([\p{L}'-]+)\b/u)?.[1] ?? words.match(/\bwhen is ([\p{L}'-]+) going\b/u)?.[1];
      const company = /\b(?:company|friends?)\b/.test(words);
      const duration = words.match(/\b\d+ minutes?\b/)?.[0] ?? (words.includes("half an hour") ? "half an hour" : "");
      const time = words.match(new RegExp(`\\bat (${timePattern})\\b`))?.[0];
      const prefix = tool === "session_reason" ? "Why did you suggest" : "Find sessions for";
      return [prefix, label, upcoming, duration, time, words.includes("evening") && "evening",
        company ? "with a friend" : friend ? `with ${friend}` : ""].filter(Boolean).join(" ");
    }
  }
}

/** The authoritative local rules also supply complete local facts. Only original member commands may cause actions. */
async function groundedSpeech(sql: Sql | null, memberId: string, text: string, model: () => Provider,
  state: SpeechState, keepContext: boolean): Promise<SayResult | null> {
  const { at, reading, care, previous, followDay, followUp } = state;
  const previousTopic = previous?.topic;
  const words = clean(text);
  const result = (message: string, actions: SayResult["actions"] = [], help: string[] = []): SayResult => ({ level: care, message, actions, help });
  const doctor = (actions: SayResult["actions"] = []) => result(say("seeDoctor"), actions, [say("doctorToday"), say("emergency")]);
  if (reading === "see_doctor") {
    const line = sql && await refuse(sql, memberId, "propose", reading, say("refused_see_doctor"), "said");
    return doctor(line ? [line] : []);
  }
  if (/^(?:please )?(?:stop(?: the (?:nudges|reminders))?|stop nudging me|quiet this week|leave me alone)[.!]?$/.test(words))
    return result(say("speechQuiet"));
  const greeting = /^(?:hello|hi|hey|good (?:afternoon|evening))(?:[, ]+mo)?[!.?]*$/.test(words);
  const identity = /^(?:who are you|what is your name|what's your name)[!?.]*$/.test(words);
  const thanks = /^(?:thanks|thank you)[!.]?$/.test(words);
  const localReply = (fallback: string) => care === "see_doctor" ? doctor() : result(care === "ease_off" ? say("easeOff") : fallback);
  if (identity) return localReply(say("introMo"));
  if (greeting || thanks) return localReply(say(greeting ? "helloMo" : "welcomeMo"));

  if (/^(?:(?:hey )?mo[, ]+)?(?:tell me )?(?:what (?:you can(?: do)?|(?:can you|do you) do)(?: for me)?|how can you help(?: me)?)[?!.]*$/.test(words))
    return result(say("speechCapabilities"));

  if (!sql) return result(say("speechUnavailable"));
  if (/^(?:(?:can|could|would) you )?(?:please )?pause (?:my|this|the) week(?: please)?[.!?]?$/.test(words)) {
    const outcome = await actPauseWeek(sql, { memberId, week: at.slice(0, 10), origin: "said", herYes: true, care });
    if ("status" in outcome) return outcome.status === 404 ? null : result(outcome.error);
    return result(outcome.line.text, [outcome.line]);
  }
  const wellbeing = await wellbeingSpeech(sql, memberId, text, at);
  if (wellbeing !== null) return result(wellbeing);
  const schedule = agendaCommand(words);
  if (schedule !== undefined) {
    if (schedule !== null && (schedule < "08:00" || schedule >= "12:00")) return result(say("agendaTimeRange"));
    await setMorningAgenda(sql, memberId, schedule, at);
    return result(schedule === null ? say("agendaOff") : say("agendaOn", { time: schedule }));
  }
  if (/^(?:good morning|morning (?:agenda|briefing)|what's on today)[?!.]?$/.test(words)) {
    const summary = await morningSummary(sql, memberId, at);
    const time = await morningAgendaTime(sql, memberId);
    return result(summary.text + "\n" + (time ? say("agendaOn", { time }) : say("agendaHint")));
  }
  if (/^(?:what(?:'s| is) my (?:weekly )?(?:goal|target)|how am i doing this week)[?!.]?$/.test(words)) {
    const progress = await weeklyProgress(sql, memberId, at);
    return result(progress?.personalised ? say("speechGoal", { dose: progress.weeklyDose, done: progress.doneThisWeek }) : say("speechNoGoal"));
  }
  const coaching = previousTopic ?? coachingTopic(words);
  if (coaching) {
    if (care === "see_doctor") return doctor();
    if (keepContext && !previousTopic && coaching !== "choose") await keepCoachingContext(sql, memberId, coaching, at);
    if (previousTopic === "mental") return result(say("mentalAlternative"));
    if (previousTopic === "social") return result(say("socialAlternative"));
    if (coaching === "physical" && !previousTopic && reading !== "ease_off") return result((await morningSummary(sql, memberId, at)).text);
    if (coaching !== "physical" && coaching !== "sessions") return result(say(coaching === "mental" ? "mentalStep" : coaching === "social" ? "socialStep" : "wellbeingHelp"));
  }
  if (/^show my demo lab history[.!?]?$/.test(words)) return result(demoLabHistory(memberId, at.slice(0, 10)));
  const walking = walkingRequest(words);
  if (walking) {
    state.evidence.localReadings = true;
    if (care === "see_doctor") return doctor();
    if (care === "ease_off") return result(say("easeOff"));
    if (walking.help !== undefined) return result(walking.help);
    return result(await walkingPreview(sql, memberId, at, walking));
  }
  if (topicsIn(words).length) {
    state.evidence.localReadings = true;
    return result((await wearableAnswer(sql, memberId, at.slice(0, 10), text))!);
  }

  if (followUp && !previousTopic) return result(say("pickTopic"));
  const activities = await sql<Activity[]>`select id, label from activity_type`;
  const preferenceQuestion = words.replace(/[?!.]+$/, "").replace(/^(?:(?:can|could|would) you (?:please )?|please )/, "");
  if (/^(?:tell me (?:a|your) preferences?|what (?:is|are) your preferences?)$/.test(preferenceQuestion))
    return result(say("speechExplainPreference"));
  if (/^(?:(?:tell|show|remind) me (?:about |of )?my preferences?|tell me what my preferences are|what(?:'s| are| is) my preferences?|what (?:preferences|activities) (?:have you remembered|do you remember|do i like)|what do you (?:know|remember) about (?:me|my preferences)|what do i like)$/.test(preferenceQuestion)) {
    return result((await memberPreferences(sql, memberId, at, activities, false)).text);
  }
  if (/^(?:please )?(?:move|reschedule) my /.test(words)) {
    const cmd = words.match(new RegExp(`^(?:please )?(?:move|reschedule) my (.+?) from (${whenPattern}) at (${timePattern}) to (?:(?:the )?next available slot|(${whenPattern}) at (${timePattern}))(?: with ([\\p{L}'-]+))?[.!]?$`, "u"));
    const activity = activities.find(a => cmd && names(a).includes(cmd[1]!));
    const validDay = (day: string | undefined) => {
      if (!day?.includes("-")) return true;
      const timestamp = Date.parse(day + "T12:00:00Z");
      return Number.isFinite(timestamp) && new Date(timestamp).toISOString().startsWith(day);
    };
    if (!cmd || !activity || !validDay(cmd[2]) || !validDay(cmd[4])) return result(say("moveHelp"));
    if (care === "see_doctor") return doctor();
    const date = (day: string) => dateRange(at.slice(0, 10), day, "").from;
    const moved = await moveBooking(sql, memberId, activity.id, { date: date(cmd[2]!), start: cmd[3]!.padStart(5, "0") },
      cmd[4] ? { date: date(cmd[4]), start: cmd[5]!.padStart(5, "0") } : null, cmd[6], care);
    return result(moved.message, moved.line ? [moved.line] : []);
  }
  const invite = words.match(/^(?:(?:can|could|would) you )?(?:please )?invite ([\p{L}' -]+?) to (?:my )?(.+)$/u);
  if (invite) {
    const slot = bookingCommand("book " + invite[2], activities);
    if (!slot) return result(say("inviteChooseBooking"));
    const range = dateRange(at.slice(0, 10), slot.day, "");
    return sql.begin(async tx => {
      const friends = await tx<{ id: string }[]>`select id from (${sharingFriends(tx, memberId)}) f where lower(name) = ${invite[1]!}`;
      if (friends.length !== 1) return result(say("inviteUnavailable"));
      const friendId = friends[0]!.id;
      const sessions = await tx<{ id: string }[]>`select s.id from booking b join session_instance s on s.id = b.session_id
        where b.member_id = ${memberId} and b.created_at <= ${at} and s.activity = ${slot.activity.id}
          and s.date between ${range.from} and ${range.to} and s.date || 'T' || s.start > ${at.slice(0, 16)}
          ${slot.start ? tx`and s.start = ${slot.start}` : tx``}
          ${slot.venue ? tx`and lower(s.name) = ${slot.venue}` : tx``}`;
      if (sessions.length !== 1) return result(say("inviteChooseBooking"));
      const made = await act(tx, { memberId, friendId, sessionId: sessions[0]!.id, action: "invite_friend", origin: "said", herYes: true, care });
      return made ? result(made.line.text, [made.line]) : result(say("inviteUnavailable"));
    });
  }
  if (/^(?:(?:can|could|would) you )?(?:please )?(?:book|reserve) (?:me )?(?:the |a )?(?:pilots|pie lattes)\b/.test(words)) {
    const pilates = activities.find(a => a.id === "pilates");
    if (pilates) await keepCoachingContext(sql, memberId, "sessions", at, pilates.id);
    const namedDay = words.match(new RegExp(`\\b(${whenPattern})\\b`))?.[1];
    if (!namedDay) return result(say("heardPilates"));
    const spokenHour = words.match(/\bat (one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|1[0-2]|[1-9])[.?!]?$/)?.[1];
    return result(say(spokenHour ? "heardPilatesHour" : "heardPilatesDay", { day: namedDay, hour: spokenHour ?? "" }));
  }
  if (/\b(?:want(?:ed)?|would like|looking|hoping) to (?:book|reserve)\b/.test(words)) {
    state.evidence.listed = true;
    const requested = namedActivity(words, activities);
    if (!requested) return result(say("speechWhichActivity"));
    if (keepContext) await keepCoachingContext(sql, memberId, "sessions", at, requested.id);
    return result(await bookingOptions(sql, memberId, requested, words, at, care, state.offers));
  }
  const book = bookingCommand(words, activities);
  const activity = namedActivity(words, activities) ?? activities.find(a => a.id === previous?.activity_id);
  const day = words.match(new RegExp(`\\b(${whenPattern})\\b`))?.[1];
  const range = dateRange(at.slice(0, 10), book ? book.day : day, book ? "" : words);
  if (book) {
    if (care === "see_doctor") {
      const line = await refuse(sql, memberId, "book", care, say("refused_see_doctor"), "said");
      return doctor([line]);
    }
    if (await mandateLevel(sql, memberId, "book") === "never") {
      const line = await refuse(sql, memberId, "book", "mandate_never", refusalText("mandate_never", book.activity.label), "said");
      return result(line.text, [line]);
    }
    const matchingTimes = await sql<(Slot & { id: string; name: string; spots: number })[]>`
      select si.id, si.date, si.start, t.label, si.area, si.name,
      si.spots_left - (select count(*)::int from booking b where b.session_id = si.id) as spots from session_instance si join activity_type t on t.id = si.activity
      where si.activity = ${book.activity.id} and si.date between ${range.from} and ${range.to}
      and si.date || 'T' || si.start > ${at.slice(0, 16)} ${book.start ? sql`and si.start = ${book.start}` : sql``}
      order by si.date, si.start, si.id`;
    const slots = matchingTimes.filter(s => !book.venue || clean(s.name) === book.venue);
    if (slots.length !== 1) {
      state.evidence.listed = true;
      const [plan] = await sql`select 1 from plan where member_id = ${memberId} and status = 'approved'
        and activity_types @> jsonb_build_array(jsonb_build_object('activityId', ${book.activity.id}::text))`;
      if (plan) {
        const matching = new Set(slots.map(slot => slot.id));
        const eligible: BookingOption[] = [];
        for (const date of new Set(slots.map(slot => slot.date))) {
          const { candidates } = await candidatesFor(sql, memberId, date, at, { spokenCare: care });
          eligible.push(...candidates.filter(c => matching.has(c.id)));
        }
        return result(eligible.length ? chooseBooking(eligible, slots, state.offers) : say("speechNoMatch"));
      }
      const line = await refuse(sql, memberId, "book", "outside_plan", refusalText("outside_plan", book.activity.label), "said");
      return result(line.text, [line]);
    }
    if (slots[0]!.spots <= 0) return result(say("speechNoMatch"));
    const made = await act(sql, { memberId, action: "book", sessionId: slots[0]!.id, origin: "said", herYes: true, care });
    return made && result(made.line.text, [made.line]);
  }
  const nextBooking = /\b(?:my next (?:booked )?(?:session|class|booking|activity)|next (?:session|class) (?:i have|i'm booked (?:into|for)))\b/.test(words);
  const ownBookings = nextBooking || /\b(?:my (?:booking|reservation)s?|(?:bookings?|reservations?) (?:that )?i (?:have|made))\b/.test(words) || /\b(my bookings|my schedule|i (?:have )?booked|am i booked)\b/.test(words)
    || /^(?:show|list|summarize) my week[!.?]?$/.test(words)
    || (activity && /\bdo i have\b/.test(words) && !/\boptions?\b/.test(words));
  if (ownBookings) {
    const rows = await sql<Slot[]>`select si.date, si.start, t.label, si.area from booking b
      join session_instance si on si.id = b.session_id join activity_type t on t.id = si.activity
      where b.member_id = ${memberId} and b.created_at <= ${at} and si.date >= ${range.from} ${!day && !/\b(?:this|next) week\b/.test(words) ? sql`` : sql`and si.date <= ${range.to}`}
      and si.date || 'T' || si.start >= ${at.slice(0, 16)} ${activity ? sql`and si.activity = ${activity.id}` : sql``}
      order by si.date, si.start, si.id limit ${nextBooking ? 1 : 5}`;
    return result(rows.length ? list(rows) : say("speechNoBookings"));
  }
  if (care === "see_doctor") return doctor();
  const why = /\bwhy\b.*\b(?:suggest(?:ed|ing)?|recommend(?:ed|ing|ation)?|pick(?:ed)?|choose|chosen)\b/.test(words);
  if (why && !activity) return result(say("whyWhich"));
  const discovery = /\b(?:which sessions?|what (?:sessions?|classes|activities)|available|options?|can i go|could i go|like company)\b/.test(words)
    || (/\b(?:when|what time|find)\b/.test(words) && (!!activity || /\b(?:sessions?|classes|going|friends?|company)\b/.test(words)));
  if (coaching === "sessions" && !followDay) return result(say("whichSessionDay"));
  if (why || coaching === "sessions" || coaching === "physical" || discovery) {
    const dates = await sql<{ date: string }[]>`select distinct date from session_instance
      where date between ${range.from} and ${range.to} order by date`;
    const friend = words.match(/\bwith ([\p{L}'-]+)\b/u)?.[1] ?? words.match(/\bwhen is ([\p{L}'-]+) going\b/u)?.[1];
    const duration = words.match(/\b(\d+) minutes?\b/)?.[1];
    const maxMinutes = duration ? Number(duration) : words.includes("half an hour") ? 30 : Infinity;
    const company = /\b(company|with (?:a |my )?friends?)\b/.test(words);
    const time = words.match(new RegExp(`\\bat (${timePattern})\\b`))?.[1]?.padStart(5, "0");
    state.evidence.listed = true;
    const rows: BookingOption[] = [];
    for (const date of dates) {
      const { candidates } = await candidatesFor(sql, memberId, date.date, at, { spokenCare: care });
      rows.push(...candidates.filter(c => (!activity || c.activity === activity.id) && c.durationMin <= maxMinutes && (!time || c.start === time) &&
        (!company || c.friendNames.length > 0) && (!friend || company || c.friendNames.some(n => clean(n) === friend)) && (!words.includes("evening") || c.start >= "17:00")));
      if (rows.length >= 5 || (why && rows.length)) break;
    }
    if (why && activity) {
      if (!rows.length) return result(say("whyNoOption", { activity: activity.label }));
      const [approved] = await sql`select 1 from plan where member_id = ${memberId} and status = 'approved'
        and activity_types @> jsonb_build_array(jsonb_build_object('activityId', ${activity.id}::text))`;
      return result([say("suggestionFit", { slot: list([rows[0]!]) }), approved && say("suggestionInPlan", { activity: activity.label })].filter(Boolean).join(" "));
    }
    if (keepContext && activity && !friend && !company && !duration && !time && !words.includes("evening") && maxMinutes === Infinity)
      await keepCoachingContext(sql, memberId, "sessions", at, activity.id);
    for (const slot of rows.slice(0, 5)) state.offers.push({id: slot.id, line: list([slot])});
    return result(rows.length ? list(rows) : say("speechNoMatch"));
  }

  // Only explicit, lasting preferences are stored. A one-off clash must not become a lasting dislike.
  const preferenceParts = words.match(/^i (?:like|love) (.+?)[.,] (?:but |it\x27s (?:the )?)?(.+)$/);
  const correction = preferenceParts?.[2]?.replace(/^(?:the )?(.+) slot (?:that )?doesn\x27t work(?: for me)?[.!]?$/, "$1 is a bad time");
  const preferenceText = preferenceParts && activity && names(activity).includes(preferenceParts[1]!) ? correction ?? words : words;
  if (preferenceText.includes("lunchtime") && /bad time|doesn\x27t work/.test(preferenceText))
    return result(say("speechWhichTime"));
  const badTime = preferenceText.match(new RegExp(`^(?:remember (?:that )?)?(${timePattern}) (?:is (?:always )?a bad time|never works for me)[.!]?$`));
  const preference = words.match(/^(?:remember (?:that )?)?i (like|dislike|don't like) (.+?)[.!]?$/);
  const ref = createHash("sha256").update(JSON.stringify([memberId, at, words])).digest("hex");
  if (badTime) {
    const start = badTime[1]!.padStart(5, "0");
    await remember(sql, memberId, { kind: "bad_time", start }, at, ref);
    return result(say("memoryBadHour", { start }));
  }
  if (preference && activity && names(activity).includes(preference[2]!)) {
    const liked = preference[1] === "like";
    await remember(sql, memberId, { kind: liked ? "loved_it" : "not_for_me", activity: activity.id }, at, ref);
    return result(say(liked ? "memoryLikesActivity" : "memoryNotActivity", { activity: activity.label }));
  }
  // The fallback classifier can prompt a clarification, never dispatch an action.
  if (/^(?:(?:can|could|would) (?:i|you) )?(?:please )?(?:book|reserve)\b/.test(words)) return result(say("bookingClarifier"));
  const keywords = words.match(/\b(?:book|reserve|move|reschedule|cancel|release|pause|stop|week|booking|spot|session)\b/g);
  if (keepContext && keywords) {
    const intent = await readIntent(model(), { text, moment: null });
    if (intent.value.kind === "request") {
      switch (intent.value.request?.action) {
        case "stop": return result(say("speechQuiet"));
        case "pause_week": return result(say("speechPause"));
        case "release_spot":
        case "move_booking": return result(say("speechManage"));
      }
    }
  }
  return localReply(say("speechClarify"));
}
