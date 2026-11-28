import { fromByteArray } from "base64-js";
import type { AudioStream } from "expo-audio";

type TurnEvents = {
  onListening: () => void;
  onCaption: (text: string) => void;
  onFinishing: () => void;
  finishRequested: () => boolean;
};

/** One single-use ASR socket owns exactly one microphone turn, including its final trailing words. */
export async function streamVoiceTurn(stream: AudioStream, token: string, signal: AbortSignal, events: TurnEvents) {
  if (signal.aborted) return "";
  await stream.start();
  let capturing = true;
  function stopMic() {
    if (capturing) {
      capturing = false;
      stream.stop();
    }
  }
  let socket: WebSocket | undefined;
  let buffers: { remove(): void } | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let cancel: (() => void) | undefined;
  try {
    if (signal.aborted) return "";
    const ws = new WebSocket("wss://api.gradium.ai/api/speech/asr?token=" + encodeURIComponent(token));
    socket = ws;
    return await new Promise<string>((resolve, reject) => {
      let ready = false;
      let firstFrame = 0;
      let lastFrame = 0;
      let lastSpeech = 0;
      let endSent = 0;
      let text = "";
      let inactiveSteps = 0;
      let lastCaption = 0;
      const opened = Date.now();
      const send = (message: object) => ws.send(JSON.stringify(message));
      const fail = (message: string) => reject(new Error(message));
      cancel = () => resolve("");
      signal.addEventListener("abort", cancel);
      function finish() {
        if (endSent || signal.aborted) return;
        endSent = Date.now();
        try {
          stopMic();
          events.onFinishing();
          send({ type: "end_of_stream" });
        } catch {
          fail("Couldn’t finish live transcription. Check your connection and retry.");
        }
      }
      ws.onopen = () => {
        if (!signal.aborted) send({ type: "setup", model_name: "default", input_format: "pcm_" + stream.sampleRate,
          json_config: { language: "en" } });
      };
      ws.onmessage = event => {
        if (signal.aborted) return;
        try {
          const message = JSON.parse(event.data as string);
          switch (message.type) {
            case "ready": ready = true; break;
            case "text": {
              if (typeof message.text !== "string" || !message.text.trim()) break;
              const word = message.text.trim();
              text += (text && !/^[,.!?;:’']/.test(word) ? " " : "") + word;
              if (text.length > 500) { fail("Try a shorter request."); break; }
              lastCaption = Date.now();
              inactiveSteps = 0;
              events.onCaption(text);
              break;
            }
            case "step":
            case "vad": {
              const probability = message.vad?.at(-1)?.inactivity_prob;
              inactiveSteps = probability > 0.5 ? inactiveSteps + 1 : 0;
              break;
            }
            case "end_of_stream":
              if (endSent && text) resolve(text);
              else fail("I didn’t catch that. Try again.");
              break;
            case "error": fail("Live transcription stopped. Check your connection and retry."); break;
          }
        } catch {
          fail("The transcription service returned an unreadable response.");
        }
      };
      ws.onerror = () => fail("Couldn’t connect to live transcription. Check your connection and retry.");
      ws.onclose = () => fail("Live transcription disconnected. Try again.");
      buffers = stream.addListener("audioStreamBuffer", ({ data }) => {
        if (!ready || endSent || signal.aborted || !data.byteLength) return;
        try {
          const samples = new Int16Array(data);
          let energy = 0;
          for (let i = 0; i < samples.length; i++) energy += samples[i]! ** 2;
          lastFrame = Date.now();
          if (energy > samples.length * 250 ** 2) lastSpeech = lastFrame;
          send({ type: "audio", audio: fromByteArray(new Uint8Array(data)) });
          if (!firstFrame) {
            firstFrame = lastFrame;
            events.onListening();
          }
        } catch {
          fail("Couldn’t stream the microphone. End voice and try again.");
        }
      });
      timer = setInterval(() => {
        const now = Date.now();
        if (endSent) {
          if (now - endSent > 8000) fail("Timed out waiting for the final transcript. Please retry.");
          return;
        }
        if (!firstFrame) {
          if (now - opened > 12000) fail(ready
            ? "No microphone frames arrived. Check your microphone input and retry."
            : "Live transcription did not connect. Check your connection and retry.");
          return;
        }
        if (now - lastFrame > 3000) return fail("The microphone stopped delivering audio. Check your input and retry.");
        if (!lastSpeech && !text && now - firstFrame > 12000) return fail("The microphone is silent. Check the input or unmute it, then retry.");
        // Gradium emits a prediction every 80 ms. Room noise can keep the microphone
        // above the energy threshold even after a speaker has finished.
        const speechEnded = text && (inactiveSteps >= 13 || now - Math.max(lastSpeech, lastCaption) >= 1200);
        const untranscribedSoundEnded = !text && lastSpeech && now - lastSpeech > 1800;
        if (events.finishRequested() || speechEnded || untranscribedSoundEnded || now - firstFrame > 30000) finish();
      }, 100);
    });
  } finally {
    clearInterval(timer);
    if (cancel) signal.removeEventListener("abort", cancel);
    buffers?.remove();
    if (socket) {
      socket.onopen = socket.onmessage = socket.onerror = socket.onclose = null;
      socket.close();
    }
    stopMic();
  }
}
