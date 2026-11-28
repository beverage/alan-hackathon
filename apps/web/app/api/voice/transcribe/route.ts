import { fail } from "@/server/http.ts";

const maxAudio = 1536 * 1024;
const maxBody = maxAudio + 8192; // Include the multipart envelope.
const endpoint = new URL("https://api.gradium.ai/api/speech/asr");
endpoint.searchParams.set("json_config", JSON.stringify({ language: "en" }));

// The demo has no login. Bound paid transcription requests per server process.
let windowStart = 0;
let requests = 0;
let inFlight = 0;

export async function POST(req: Request) {
  if (req.headers.get("x-move-together-surface") === "projector") return fail(403, "Member access required");
  const key = process.env.GRADIUM_API_KEY;
  if (!key) return fail(503, "Transcription is unavailable.");
  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;") || !req.body) return fail(400, "Expected an audio upload.");
  if (Number(req.headers.get("content-length")) > maxBody) return fail(413, "Recording is too large.");
  if (Date.now() - windowStart >= 60_000) {
    windowStart = Date.now();
    requests = 0;
  }
  if (requests >= 30 || inFlight >= 4) return fail(429, "Voice is busy. Try again shortly.");
  inFlight++;
  try {
    let size = 0;
    const limited = req.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        size += chunk.byteLength;
        if (size > maxBody) throw new Error("Recording is too large");
        controller.enqueue(chunk);
      },
    }));
    const form = await new Response(limited, { headers: { "Content-Type": contentType } }).formData().catch(() => null);
    if (size > maxBody) return fail(413, "Recording is too large.");
    const audio = form?.get("audio");
    if (!(audio instanceof Blob) || audio.size <= 44) return fail(400, "Expected a WAV recording.");
    if (audio.size > maxAudio) return fail(413, "Recording is too large.");
    // Expo's PCM recorder emits a standard 44-byte WAV header, with the hardware sample rate.
    const header = Buffer.from(await audio.slice(0, 44).arrayBuffer());
    const rate = header.readUInt32LE(24);
    if (header.toString("ascii", 0, 4) !== "RIFF" || header.toString("ascii", 8, 16) !== "WAVEfmt " ||
        header.readUInt16LE(20) !== 1 || header.readUInt16LE(22) !== 1 || header.readUInt16LE(34) !== 16 ||
        header.toString("ascii", 36, 40) !== "data" || header.readUInt32LE(40) !== audio.size - 44 ||
        rate < 8000 || rate > 96000 || (audio.size - 44) > rate * 2 * 32) {
      return fail(400, "Expected a short mono PCM WAV recording.");
    }
    if (requests >= 30) return fail(429, "Voice is busy. Try again shortly.");
    requests++;
    const response = await fetch(endpoint, {
      method: "POST", headers: { "Content-Type": "audio/wav", "x-api-key": key }, body: audio,
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(25_000)]),
    });
    if (!response.ok) return fail(502, "Transcription failed.");
    const words: string[] = [];
    for (const line of (await response.text()).split("\n")) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.type === "error") return fail(502, "Transcription failed.");
      if (event.type === "text") {
        if (typeof event.text !== "string") return fail(502, "Transcription failed.");
        words.push(event.text.trim());
      }
    }
    const text = words.filter(Boolean).join(" ");
    if (text.length > 500) return fail(422, "Try a shorter request.");
    return Response.json({ text }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "Transcription is unavailable.");
  } finally {
    inFlight--;
  }
}
