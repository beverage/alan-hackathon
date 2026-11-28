// Claude receives a closed semantic sketch. Private text and tool results are hydrated locally after validation.
import { extract, type Provider } from "@base/core";
import { z } from "zod";
import { hasCompanionNever } from "./move-together-words.ts";

const signals = {
  identity: /\b(?:who are you|what is mo|what are you|your name|introduce yourself)\b/i,
  capabilities: /\b(?:what can you|how can you help|what do you do|how does this work|help me get started)\b/i,
  greeting: /^(?:hey|hi|hello|thanks|thank you)[.!? ]*$/i,
  morning: /\b(?:morning|mornings|breakfast|start (?:the|my) day)\b/i,
  agenda: /\b(?:agenda|briefing|what.s on|day ahead|day look like)\b/i,
  schedule: /\b(?:schedule|bookings?|booked|reservation|signed up|lined up|calendar)\b/i,
  soonest: /\b(?:next|soonest|upcoming|coming up|first)\b/i,
  activities: /\b(?:sessions?|class(?:es)?|activities|exercise|workouts?|pilates|swim(?:ming)?|yoga|walk(?:ing)?|run(?:ning)?|sports?)\b/i,
  availability: /\b(?:availab\w*|openings?|a spot|options?|could i go|where can i|find me)\b/i,
  goal: /\b(?:goals?|targets?|progress|on track|how many more|times (?:left|remaining)|need to show up)\b/i,
  preferences: /\b(?:prefer\w*|remember|enjoy(?:ed|ing)|memor(?:y|ies)|what i like|what do i like|favourites?|favorites?)\b/i,
  tailored: /\b(?:personali[sz]e\w*|tailor\w*|based on|what suits me|that suit(?:s)? me|picked for me|fit my preferences)\b/i,
  device: /\b(?:wearable|tracker|device|watch|sleep|slept|steps|resting heart rate|readings?)\b/i,
  lab: /\b(?:lab|labs|blood test)\b/i,
  projection: /\b(?:what if|what would happen|preview|scenario|simulate|what difference|if i (?:walk|add))\b/i,
  explanation: /\b(?:why|reason|how come|recommended|suggested)\b/i,
  mental: /\b(?:mental|mind|calm|unwind|stress\w*|overwhelm\w*|hectic|rushed|scattered|frazzled|focus|breather|quiet|headspace)\b/i,
  social: /\b(?:social|lonel\w*|compan(?:y|ion)|connect\w*|reach out|friends?|neighbou?rs?|someone|together)\b/i,
  movement: /\b(?:physical|mov(?:e|ing|ement)|active|fitness|walk(?:ing)?|stretch|workout|exercise|easy run)\b/i,
  small_step: /\b(?:short|gentle|quick|little|tiny|small|ease into|easy start|few minutes)\b/i,
  busy: /\b(?:hectic|busy|rushed|no time|hard to fit|too much|packed)\b/i,
  timing: /\b(?:today|tomorrow|yesterday|last night|this week|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i,
  followup: /\b(?:another|what else|tell me more|sounds good|that one|other ideas?|one more|how about|something else)\b/i,
};
// Only words from this closed everyday vocabulary can cross the boundary. Ordering preserves e.g. "not alone".
const everyday = new Set(("i me my you your we our not never no don't can't want like prefer would could should can is how what why " +
  "when if with without alone together someone friend neighbour neighbor morning mornings evening week today tomorrow before after " +
  "short gentle walk walking stroll movement exercise hectic rushed busy scattered frazzled calm quiet pause break breathe " +
  "suggest recommendation recommend something based on preferences personalized tailored interests enjoy enjoyed usually favorite class classes options back to meetings meeting work between tasks prefer early late lunch tired energy usually often start ease into manage difficult hard easy try first another instead one more too little time routine help idea better " +
  "tell about have has already wanted would like book reserve for booking bookings reservations signed registered attending attended completed history check ins activities profile am doing current selected swimming swim " +
  "next booked class session goals sleep slept steps progress remember enjoying liked enjoyed social mental physical many more times need show up by sunday monday tuesday wednesday thursday friday saturday remaining left").split(" "));
export function moChatSignals(text: string): string[] {
  const concepts = Object.entries(signals).filter(([, pattern]) => pattern.test(text)).map(([key]) => key);
  const words = text.toLowerCase().replaceAll("’", "'").match(/[a-z]+(?:'[a-z]+)?/g) ?? [];
  return [...concepts, ...words.filter(word => everyday.has(word) || catalogue.has(word)).slice(0, 48).map(word => "word:" + word)];
}

const tools = {
  receipt: "the authoritative outcome of the request, already decided locally",
  agenda: "today's personal overview and upcoming activities",
  profile: "whose profile is selected and who a booking would be for",
  bookings: "look up the signed-up sessions this member already has, including the booking they ask you to tell them about",
  booking_options: "look up concrete eligible times for an activity the member wants to book; returns exact requests they can use to confirm",
  activity_history: "this member's recent completed activities, from actual check-ins",
  next_booking: "next booked session, when the question concerns an existing class or reservation",
  sessions: "eligible activity options or available places",
  goals: "member's own goals, actual attendance, and remaining weekly target",
  memory: "activities the member remembers enjoying or disliking; look up stated preferences, not public class options",
  wearables: "private activity or sleep summary",
  lab_history: "fictional lab history only",
  walking_preview: "a hypothetical walking scenario, only for explicit what-if questions",
  session_reason: "why an activity fits the member's recorded preferences or plan",
  physical: "gentle everyday movement ideas; no session booking",
  mental: "everyday ideas for busy mornings, quiet moments or focus",
  social: "low-pressure ways of reaching out to someone, only if the member wishes",
  identity: "what Mo is and who it is for",
  help: "what Mo can do, or clarify an unfamiliar question",
} as const;
export type MoReadTool = keyof typeof tools;
type ReceiptTopic = "booking" | "schedule" | "goal" | "preference" | "sharing";
// The public timetable's categories; new or member-authored identifiers must never enter the model prompt by accident.
const catalogue = new Set("walking nordic_walking running_moderate running_intensive yoga pilates tai_chi swimming aqua_fitness cycling judo golf tennis boxing horse_riding climbing padel fencing".split(" "));
export type MoReadResult = { guidance: "mental" | "social" | "physical" } | string | { text: string; status: "available" | "empty" | "limited"; topic?: ReceiptTopic; activityPreferences?: string[] } | null;

const toolNames = Object.keys(tools) as [MoReadTool, ...MoReadTool[]];
const planSchema = z.object({ tools: z.array(z.enum(toolNames)).max(2) }).strict();
const receiptNext = {
  booking: "Would you like to review your bookings?",
  schedule: "Would you like to see your schedule?",
  goal: "Would you like to review your goals?",
  preference: "Would you like to review your preferences?",
  sharing: "Would you like to check your sharing settings?",
  clarify: "Would you like to look at another option?",
};
const composeSchema = z.object({
  reply: z.string().min(1).max(1100),
  receiptNext: z.enum(["booking", "schedule", "goal", "preference", "sharing", "clarify", "none"]).optional(),
});
const coaching = {
  mental: "Offer one optional everyday reset, e.g. pause before the first task, clear one distraction, or notice the surroundings.",
  social: "Offer one low-pressure way the member could connect themselves. Accept that they may prefer to go alone.",
  physical: "Suggest a comfortable small movement the member chooses. No exercise prescription, predicted health effect or obligation.",
};
const system = "You are Mo, the Move Together activity and everyday wellbeing companion built for the Alan AI Health Hack. Answer the member directly, specifically and warmly in one or two short sentences. Introduce yourself naturally for a greeting, acknowledge thanks briefly, and ask at most one useful follow-up. Avoid stock menus and forced encouragement. The signals and ordered words are intentionally incomplete: ask if their meaning is unclear. Never reconstruct missing names or private details. The app knows the selected member and can book or move eligible sessions and invite an opted-in friend on request. Use help for a question about these abilities. An explicit request goes to the booking service; only its receipt establishes what happened. Never guess the member’s name, diagnose, prescribe or promise a health outcome.";

// Every nonpublic fact must be a local reference. Reject model-authored claims about actions or medical treatment.
function renderReply(template: string, facts: string[]) {
  const refs = [...template.matchAll(/\{F([12])\}/g)].map(m => Number(m[1]) - 1);
  if (refs.length !== facts.length || new Set(refs).size !== refs.length || refs.some(i => !facts[i])) return null;
  const prose = template.replace(/\{F[12]\}/g, "");
  const actions = /\b(?:booked|reserved|scheduled|invited|messaged|notified|sent|rescheduled|cancelled|canceled|deleted|removed|saved|updated|recorded|completed|paused|charged|refunded|confirmed|contacted|shared|diagnosed|prescribed)\b/i;
  const promises = /\b(?:I|we)(?:['’]ll| will| can| am going to| have|['’]ve)\s+(?:now |already )?(?:book|reserve|schedule|invite|message|notify|send|contact|change|cancel|diagnose|prescribe|treat)\b/i;
  const personalClaim = /\b(?:your (?:next (?:booking|class|session)|weekly (?:target|goal)|heart rate|sleep score|lab result|appointment|friend['’]s name) (?:is|was|will)|you (?:slept|walked|attended|have (?:a|an) (?:class|session|booking|condition))|you should (?:take|stop taking) (?:medication|medicine))\b/i;
  if (/[{}<>]|https?:|\b\d{1,2}:\d{2}\b/i.test(prose) || actions.test(prose) || promises.test(prose) || personalClaim.test(prose) || hasCompanionNever(prose)) return null;
  return template.replace(/\{F([12])\}/g, (_, n: string) => facts[Number(n) - 1]!).trim() || null;
}

export async function runMoChat(model: Provider, signalsIn: string[], read: (tool: MoReadTool) => Promise<MoReadResult>): Promise<string | null> {
  if (signalsIn.some(s => ["write", "protected", "safety"].includes(s))) return null;
  const receipt = signalsIn.length === 1 && signalsIn[0] === "receipt";
  const meaning = Object.keys(signals).filter(key => signalsIn.includes(key));
  const words = signalsIn.filter(s => s.startsWith("word:") && (everyday.has(s.slice(5)) || catalogue.has(s.slice(5)))).slice(0, 48).map(s => s.slice(5));
  const menu = toolNames.filter(name => name !== "receipt");
  let requested: MoReadTool[] = ["receipt"];
  if (!receipt) {
    const planned = await extract(model, { task: "mo.chat.plan", instructions: system +
      " Select at most two of these read tools only when needed for the question. No lookup is required for ordinary conversation. A hectic morning can be an everyday coaching question rather than an agenda request; a walk with a neighbour can combine physical and social. Distinguish recalling a preference from finding a recommendation. For pure recall such as asking which class they remember enjoying, select memory ALONE: the word class does not request a session lookup. For a general idea based on preferences, select memory alone and use the remembered category to compose one suggestion. Add sessions only when they ask for an available class, specific time, or place. A request for an idea by itself is not a request to list sessions. Help is for questions about your capabilities. Use bookings for a reservation they already have; use booking_options when they want to book an activity but have not selected a session. Use goals for progress and activity_history for completed activities. For a personal fact choose the relevant tool. The server scopes each tool to the member speaking.",
      input: JSON.stringify({signals: meaning, words, tools: menu.map(name => ({name, use: tools[name]}))}),
      schema: planSchema, fallback: { tools: [] } });
    if (planned.source !== "model" || planned.value.tools.includes("receipt")) return null;
    requested = [...new Set(planned.value.tools)];
  }
  const results = await Promise.all(requested.map(async tool => {
    const result = await read(tool);
    const value = typeof result === "string" ? {text: result, status: "available" as const} : result;
    return {tool, value};
  }));
  const facts: string[] = [];
  const hints = results.map(({tool, value}) => {
    if (value && "guidance" in value)
      return value.guidance === tool && Object.hasOwn(coaching, tool) ? {tool, guidance: coaching[value.guidance]} : {tool, status: "unavailable"};
    if (!value?.text.trim()) return {tool, status: "unavailable"};
    const hint = Object.hasOwn(coaching, tool) && value.status === "available" ? coaching[tool as keyof typeof coaching] : null;
    if (hint) return {tool, guidance:hint};
    facts.push(value.text);
    const topic = value.topic && ["booking","schedule","goal","preference","sharing"].includes(value.topic) ? value.topic : undefined;
    const wantsPreferences = meaning.includes("tailored") || (meaning.includes("preferences") && (meaning.includes("activities") || meaning.includes("movement")));
    const activityPreferences = tool === "memory" && wantsPreferences && value.status === "available" &&
      Array.isArray(value.activityPreferences) ? [...new Set(value.activityPreferences.filter(p => catalogue.has(p)))].slice(0, 3) : [];
    return {tool, ref:"F" + facts.length, status:value.status, topic, ...(activityPreferences.length ? {activityPreferences} : {})};
  });
  if (receipt && !facts.length) return null;
  const tailoredIdea = hints.length === 1 && hints.some(hint => "activityPreferences" in hint && hint.activityPreferences?.length);
  const composed = await extract(model, {task:"mo.chat.compose", instructions: system +
    " Write your own concise conversational answer, usually 1–3 sentences. Avoid a follow-up after a straightforward lookup unless it resolves a genuine ambiguity. For everyday coaching acknowledge the specific situation, offer one feasible idea, and ask a relevant follow-up only if useful. For no lookup, answer or ask a natural question. Respect negation and time pressure. For a local fact, place its {F1} or {F2} exactly once intact; each expands to a complete authoritative sentence. Never paraphrase or add a private fact. If approved activityPreferences are present, use one of those public activity names in a concrete optional suggestion when the member asks for a recommendation, without implying an available class or making a booking. For a receipt set reply to exactly {F1}, then choose a relevant receiptNext matching its topic, clarify for a limited or empty outcome, or none. The factual receipt is immutable. An unavailable or empty result must never become a factual claim. No invented names or times. Do not refer to tools or internal privacy signals." +
    (tailoredIdea ? " This is a request for an idea. Reply with one concrete suggestion using the supplied activity category. Omit the memory reference on this turn; the member already knows their preference." : ""),
    input:JSON.stringify({signals:meaning,words,results:hints}),schema:composeSchema,fallback:{reply:""}});
  if (composed.source === "model") {
    if (receipt) {
      // Even a grammatically harmless preface could negate a refusal. Only the local receipt can state what happened.
      const next = composed.value.receiptNext;
      const value = results[0]?.value;
      const source = value && "text" in value ? value : undefined;
      const relevant = next === source?.topic || (next === "clarify" && source?.status !== "available");
      return next && next !== "none" && relevant ? facts[0] + "\n" + receiptNext[next] : facts[0]!;
    }
    const grounded = renderReply(composed.value.reply, tailoredIdea && !composed.value.reply.includes("{F1}") ? [] : facts);
    if (grounded) return grounded;
  }
  return facts.join("\n") || null;
}
