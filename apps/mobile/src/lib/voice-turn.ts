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
