import { z } from "zod";
import { validVoiceTicket } from "@/server/voice-ticket.ts";
import { body, fail } from "@/server/http.ts";

const requestSchema = z.object({ text: z.string().min(1).max(4000), voiceTicket: z.string().max(80) });

export async function POST(req: Request) {
  const input = await body(req, requestSchema);
  if (input instanceof Response) return input;
  const key = process.env.GRADIUM_API_KEY;
  if (!key) return fail(503, "Voice is unavailable.");
  if (!validVoiceTicket(key, input.text, input.voiceTicket)) return fail(403, "Voice reply expired or invalid.");
  try {
    const audio = await fetch("https://api.gradium.ai/api/post/speech/tts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": key },
      body: JSON.stringify({ text: input.text, voice_id: "Bla6SbVMczYnOhfK", output_format: "wav", only_audio: true }),
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(20000)]),
    });
    if (!audio.ok || !audio.body) return fail(502, "Voice is unavailable.");
    return new Response(audio.body, { headers: { "Content-Type": "audio/wav", "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "Voice is unavailable.");
  }
}
