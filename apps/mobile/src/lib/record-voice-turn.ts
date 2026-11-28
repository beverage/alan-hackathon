import { setAudioModeAsync, type AudioStream } from "expo-audio";
import { File } from "expo-file-system";
import { apiUrl } from "./api.ts";

export async function recordVoiceTurn(
  stream: AudioStream,
  signal: AbortSignal,
  finished: () => boolean,
  onListening: () => void,
  onTranscribing: () => void,
): Promise<string> {
  let started = false;
  let lastSpeech = 0;
  const meter = stream.addListener("audioStreamBuffer", ({ data }) => {
    const samples = new Int16Array(data);
    let energy = 0;
    for (let i = 0; i < samples.length; i++) energy += samples[i]! ** 2;
    // RMS amplitude 250 is about -42 dBFS for signed 16-bit PCM.
    if (energy > samples.length * 250 ** 2) lastSpeech = Date.now();
  });
  let uri: string | null = null;
  try {
    await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
    if (signal.aborted) return "";
    await stream.start();
    started = true;
    if (signal.aborted) return "";
    ({ uri } = await stream.startFileRecordingAsync({ format: "wav" }));
    if (signal.aborted) return "";
    onListening();
    const start = Date.now();
    // Bound mono int16 uploads to 1.4 MB even when the device chooses a higher sample rate.
    const maxDurationMs = Math.min(20000, 1000 * 1400000 / (2 * stream.sampleRate));
    while (!signal.aborted && !finished()) {
      await new Promise(resolve => setTimeout(resolve, 150));
      if (signal.aborted) return "";
      const now = Date.now();
      if (lastSpeech && now - lastSpeech > 1100) break;
      if (!lastSpeech && now - start > 10000) throw new Error("I didn’t hear anything. Try again.");
      if (now - start > maxDurationMs) break;
    }
    if (signal.aborted) return "";
    await stream.stopFileRecordingAsync();
    stream.stop();
    started = false;
    if (signal.aborted) return "";
    onTranscribing();
    const form = new FormData();
    form.append("audio", { uri, name: "turn.wav", type: "audio/wav" } as unknown as Blob);
    const result = await fetch(apiUrl().replace(/\/$/, "") + "/api/voice/transcribe", {
      method: "POST", body: form, signal,
    });
    if (!result.ok) throw new Error("Voice transcription is unavailable. Try again or type your message.");
    const { text } = await result.json();
    if (typeof text !== "string" || !text.trim()) throw new Error("I didn’t catch that. Try again.");
    return text.trim();
  } finally {
    meter.remove();
    if (started) {
      try { stream.stop(); } catch { /* Closing voice can release the stream during capture. */ }
    }
    if (uri) {
      const recording = new File(uri);
      if (recording.exists) recording.delete();
    }
  }
}
