import type { SayResult } from "@base/shared";

/** A reply belongs to the recognition turn that requested it. Closing, interrupting, or switching members retires it. */
export async function playVoiceReply(signal: AbortSignal, work: {
  request: () => Promise<SayResult>;
  show: (reply: SayResult, words: string) => void;
  synthesize: (words: string, ticket?: string) => Promise<Uint8Array>;
  prepareOutput: () => Promise<void>;
  play: (audio: Uint8Array) => void;
  failed: () => void;
}) {
  try {
    const reply = await work.request();
    if (signal.aborted) return;
    const words = [reply.message, ...reply.help].join(" ");
    work.show(reply, words);
    if (signal.aborted) return;
    const audio = await work.synthesize(words, reply.voiceTicket);
    if (signal.aborted) return;
    await work.prepareOutput();
    if (!signal.aborted) work.play(audio);
  } catch {
    if (!signal.aborted) work.failed();
  }
}

const spokenWords = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;

/** The card choice she named out loud, in plain code: its label inside what she said ("yes please" is Yes; the longest
 *  label wins, so "not this one" is not "Not now"), or what she said inside exactly one label ("fine" is "It was fine").
 *  or a plain "yeah" / "no thanks" on a card with a yes or a "not now".
 *  Null when no choice or more than one fits: then nothing is tapped for her. */
export function spokenChoice<C extends { id: string; label: string }>(text: string, choices: C[], loose = false): C | null {
  const said = spokenWords(text);
  if (!said.trim()) return null;
  const named = choices.filter(c => said.includes(spokenWords(c.label))).sort((a, b) => b.label.length - a.label.length);
  if (named[0] && named[0].label.length !== named[1]?.label.length) return named[0];
  if (named.length) return null;
  const partial = choices.filter(c => spokenWords(c.label).includes(said));
  if (partial.length === 1) return partial[0]!;
  // On a card that takes her words (`loose`), a word misheard a little ("love it" for "Loved it"): the first four
  // letters of a label's longer words, in one label only. Not elsewhere: "is Léa going?" must not tap "Still going".
  const heard = said.trim().split(" ");
  const near = !loose ? [] : choices.filter(c => spokenWords(c.label).trim().split(" ").some(w => w.length >= 5 && heard.some(h => h.startsWith(w.slice(0, 4)))));
  if (near.length === 1) return near[0]!;
  // An everyday yes or no, for the cards whose choices are a yes and a "not now".
  const plain = /^ (?:yeah|yep|yup|sure|ok|okay|please|go ahead|do it|book it|sounds good) /.test(said) ? "yes"
    : /^ (?:no|nope|nah|later|maybe later|not today|not right now) /.test(said) ? "not_now" : null;
  return choices.find(c => c.id === plain) ?? null;
}
