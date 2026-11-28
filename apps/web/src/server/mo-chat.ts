// Claude receives a closed semantic sketch. Private text and tool results are hydrated locally after validation.
import { extract, type Provider } from "@base/core";
import { z } from "zod";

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
  goal: /\b(?:goals?|targets?|progress|on track)\b/i,
  preferences: /\b(?:prefer\w*|remember|memor(?:y|ies)|what i like|what do i like|favourites?|favorites?)\b/i,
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
export function moChatSignals(text: string): string[] {
  return Object.entries(signals).filter(([, pattern]) => pattern.test(text)).map(([key]) => key);
}

const tools = {
  receipt: { when: [], description: "the authoritative outcome of the request, already decided locally" },
  agenda: { when: ["agenda", "morning", "schedule"], description: "today's personal overview and upcoming activities" },
  bookings: { when: ["schedule"], description: "the member's existing bookings" },
  next_booking: { when: ["soonest"], description: "next booked session, when the question concerns an existing class or reservation" },
  sessions: { when: ["activities", "availability"], description: "eligible activity options or available places" },
  goals: { when: ["goal"], description: "member's own goals and progress" },
  memory: { when: ["preferences"], description: "explicit preferences the member allowed Mo to remember" },
  wearables: { when: ["device"], description: "private activity or sleep summary" },
  lab_history: { when: ["lab"], description: "fictional lab history only" },
  walking_preview: { when: ["projection"], description: "a hypothetical walking scenario, only for explicit what-if questions" },
  session_reason: { when: ["explanation"], description: "why an activity fits the member's recorded preferences or plan" },
  physical: { when: ["movement", "small_step"], description: "gentle everyday movement ideas; no session booking" },
  mental: { when: ["mental", "busy"], description: "everyday ideas for busy mornings, quiet moments or focus" },
  social: { when: ["social"], description: "low-pressure ways of reaching out to someone, only if the member wishes" },
  identity: { when: ["identity"], description: "what Mo is and who it is for" },
  help: { when: ["capabilities"], description: "what Mo can do, or clarify an unfamiliar question" },
} satisfies Record<string, {when:string[]; description:string}>;
export type MoReadTool = keyof typeof tools;
const receiptQuestions = {
  booking: "Would you like to review your bookings?",
  schedule: "Would you like to see your schedule?",
  goal: "Would you like to review your goals?",
  preference: "Would you like to review your preferences?",
  sharing: "Would you like to check your sharing settings?",
  clarify: "Would you like to look at another option?",
};
export type MoReadResult = string | { text: string; status: "available" | "empty" | "limited"; topic?: Exclude<keyof typeof receiptQuestions, "clarify"> } | null;

const toolNames = Object.keys(tools) as [MoReadTool, ...MoReadTool[]];
const planSchema = z.object({ tools: z.array(z.enum(toolNames)).max(2) }).strict();
const composeSchema = z.object({
  intro: z.enum(["none", "overview", "options"]).optional(),
  facts: z.array(z.enum(["F1", "F2"])).max(2),
  reply: z.string().max(550).optional(),
  receiptFollowup: z.enum(["none", "booking", "schedule", "goal", "preference", "sharing", "clarify"]).optional(),
  // A compositional alternative for novel questions whose free-form wording falls outside the factual guard.
  question: z.object({
    opening: z.enum(["Would you like to try", "How about", "Would you prefer", "What about", "Could you make time for"]),
    focus: z.enum(["a small step", "a quiet minute", "a short break", "a gentle walk", "a short walk with a neighbour",
      "a walk with a friend", "a quick hello", "a moment to yourself", "a different activity", "another option"]),
    timing: z.enum(["", "today", "before breakfast", "this morning", "this week", "after work", "first"]),
  }).optional(),
}).strict();

const system = "You are Mo, a private activity and everyday wellbeing companion. Be warm, specific and low-pressure. The member chooses. The signals are a privacy-preserving semantic sketch, not their verbatim words. Never infer a diagnosis, give medical advice, invent personal facts or claim anything was booked, sent, changed, completed or saved.";
// Novel phrasing is allowed within a small conversational grammar. It cannot assert an external fact or authorize an action.
const step = "(?:a |one |the |your )?(?:(?:short|small|quiet|quick|gentle|easy|brief|first|next|simple|little|social|physical|mental|weekly|busy) ){0,3}(?:walk|break|pause|step|moment|minute|morning|idea|option|goal|activity|session|plan|booking|check-in|hello|stretch|breather|routine|start|company|movement|time|schedule|progress|wellbeing)(?: with (?:a |your )?(?:friend|neighbou?r|someone))?";
const when = "(?: today| tomorrow| this (?:week|morning|evening)| (?:before|after) (?:breakfast|lunch|work)| (?:in|into|for|to) (?:your|the|this) (?:day|morning|week|routine|schedule)| for you| right now| first| together| on your own){0,3}";
const askPreference = "(?:would you (?:like|prefer|enjoy|try|choose)(?: to (?:try|explore|start with|look at|talk about|plan|review|choose|take))?|could you (?:try|choose|take|make time for)|how about|what about|how would you feel about) ";
const question = new RegExp("^(?:" + askPreference + step + "(?: or " + step + ")?|" +
  "(?:would|could) " + step + " (?:feel (?:right|manageable|easier|useful|possible)|work|help|fit))" + when + "$", "i");
const openQuestion = /^(?:what would (?:you like to (?:explore|focus on|try|talk about|do)|feel manageable|work best for you)(?: today| first| this morning| this week)?|where would you like to start|which (?:option|idea|step|one) (?:feels|sounds) (?:right|manageable|best|easiest)(?: for you)?|how (?:does|would) that (?:feel|sound)(?: to you)?)$/i;

function renderReply(template: string, facts: string[]) {
  const refs = [...template.matchAll(/\{F([12])\}/g)].map(m => Number(m[1]) - 1);
  if (refs.length !== facts.length || new Set(refs).size !== refs.length || refs.some(i => !facts[i])) return null;
  const prose = template.replace(/\{F[12]\}/g, "").trim();
  if (prose) {
    if (!prose.endsWith("?")) return null;
    const wording = prose.slice(0, -1).trim();
    if (!question.test(wording) && !openQuestion.test(wording)) return null;
    // A reference embedded inside the question could change its meaning.
    if (!template.trim().startsWith(prose) && !template.trim().endsWith(prose)) return null;
  }
  return template.replace(/\{F([12])\}/g, (_, n: string) => facts[Number(n) - 1]!).trim() || null;
}

export async function runMoChat(model: Provider, signalsIn: string[], read: (tool: MoReadTool) => Promise<MoReadResult>): Promise<string | null> {
  const receipt = signalsIn.length === 1 && signalsIn[0] === "receipt";
  if (signalsIn.some(s => ["write", "protected", "safety"].includes(s))) return null;
  const meaning = receipt ? ["receipt"] : Object.keys(signals).filter(key => signalsIn.includes(key));
  const menu: MoReadTool[] = receipt ? ["receipt"] : toolNames.filter(name => tools[name].when.some(signal => meaning.includes(signal)) || name === "help");
  const planned = await extract(model, { task: "mo.chat.plan", instructions: system +
    " Select zero, one or at most two of the offered read tools. Match intent rather than isolated nouns: everyday coaching can combine physical and social; a hectic morning is a coaching question unless an agenda was requested. Use zero for open conversation, clarification, or a greeting. For the single receipt signal select receipt only.",
    input: JSON.stringify({ signals: meaning, tools: menu.map(name => ({name, use: tools[name].description})) }),
    schema: planSchema, fallback: {tools: []} });
  if (planned.source !== "model" || planned.value.tools.some(t => !menu.includes(t))) return null;
  const requested = receipt ? ["receipt" as const] : planned.value.tools;
  const reads = await Promise.all([...new Set(requested)].map(async tool => {
    const value = await read(tool);
    return typeof value === "string" ? {tool, text:value, status:"available"} : value && {...value, tool};
  }));
  const results = reads.filter(r => r && r.text.trim()).map(r => r!);
  const refs = results.map((r,i) => ({ ref: "F" + (i+1), meaning: r.tool, status: r.status }));
  const receiptTopic = results[0] && "topic" in results[0] ? results[0].topic : undefined;
  const allowedNext = receipt ? ["none", ...(receiptTopic && Object.hasOwn(receiptQuestions, receiptTopic) ? [receiptTopic] : []),
    ...(results[0]?.status === "limited" || results[0]?.status === "empty" ? ["clarify"] : [])] : [];
  const composed = await extract(model, { task:"mo.chat.compose", instructions: system +
    ' Write the actual member-facing reply as a template. Use every supplied reference exactly once as a standalone paragraph, e.g. "{F1}". Its complete authoritative text is inserted locally. You can choose the order. Also write one optional original conversational question for everyday coaching or clarification, sensitive to the signals. Examples: "Would a short walk with a neighbour fit into your morning?", "How about a quiet minute before breakfast?", "What would you like to focus on today?" Put only standalone reference paragraphs in reply. For coaching also generate one optional question by composing its opening, focus and timing fields, matching the signals. Write no introductory sentences. For limited or empty results avoid suggesting follow-through. Use only everyday low-risk nouns and simple questions. For a factual lookup just use its references. Include the reference IDs in facts. For a local action receipt, keep its reference intact and choose a useful receiptFollowup from allowedNext, or none. No markdown, invented facts, instructions, or other prose.',
    input: JSON.stringify({signals: meaning, references: refs, allowedNext}), schema: composeSchema, fallback:{facts: []} });
  const facts = results.map(r => r.text);
  if (composed.source === "model") {
    const c = composed.value;
    const order = c.facts.map(id => Number(id.slice(1)) - 1);
    const ordered = order.length === facts.length && new Set(order).size === order.length && order.every(i => facts[i])
      ? order.map(i => facts[i]) : facts;
    // A completed or declined command can only report its exact locally verified outcome.
    if (receipt) {
      if (!facts[0]) return null;
      const next = c.receiptFollowup;
      return next && next !== "none" && allowedNext.includes(next) ? facts[0] + "\n" + receiptQuestions[next] : facts[0];
    }
    const rendered = c.reply && renderReply(c.reply, facts);
    const text = rendered || ordered.join("\n");
    const coaching = !results.length || results.some(r => ["mental", "physical", "social", "help"].includes(r.tool));
    if (c.question && coaching && !results.some(r => r.status !== "available") && !rendered?.includes("?")) {
      const {opening, focus, timing} = c.question;
      const next = [opening, focus, timing].filter(Boolean).join(" ") + "?";
      return [text, next].filter(Boolean).join("\n");
    }
    return text || null;
  }
  return facts.join("\n") || null;
}
