import type { AudioStream } from "expo-audio";
import { afterEach, expect, it, vi } from "vitest";
import { streamVoiceTurn } from "../src/lib/stream-voice-turn.ts";

class Socket {
  static current: Socket;
  constructor() { Socket.current = this; }
  onopen = () => {};
  onmessage = (_event: { data: string }) => {};
  send = vi.fn();
  close = vi.fn();
  receive(event: object) { this.onmessage({ data: JSON.stringify(event) }); }
}

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

async function start() {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", Socket);
  let frame = (_data: ArrayBuffer) => {};
  const stream = {
    start: vi.fn(async () => {}), stop: vi.fn(), sampleRate: 24000,
    addListener: (_event: string, handle: (buffer: { data: ArrayBuffer }) => void) => {
      frame = data => handle({ data });
      return { remove: vi.fn() };
    },
  };
  const owner = new AbortController();
  const events = { onListening: vi.fn(), onCaption: vi.fn(), onFinishing: vi.fn(), finishRequested: vi.fn(() => false) };
  const turn = streamVoiceTurn(stream as unknown as AudioStream, "temporary-token", owner.signal, events);
  await Promise.resolve();
  const ws = Socket.current;
  ws.onopen();
  return { stream, ws, owner, events, turn, frame };
}

it("sends PCM live, shows incremental words, and submits the complete transcript only after acknowledgement", async () => {
  const { ws, stream, events, frame, turn } = await start();
  const audio = new Int16Array([4000, 3000]).buffer;
  frame(audio);
  expect(events.onListening).not.toHaveBeenCalled();
  ws.receive({ type: "ready" });
  expect(events.onListening).not.toHaveBeenCalled();
  frame(audio);
  expect(events.onListening).toHaveBeenCalledOnce();
  expect(ws.send).toHaveBeenCalledWith(JSON.stringify({ type: "audio", audio: Buffer.from(audio).toString("base64") }));
  ws.receive({ type: "text", text: "Book" });
  expect(events.onCaption).toHaveBeenLastCalledWith("Book");
  for (let i = 0; i < 3; i++) ws.receive({ type: "step", vad: [{ inactivity_prob: 0.9 }] });
  await vi.advanceTimersByTimeAsync(600);
  events.finishRequested.mockReturnValue(true);
  await vi.advanceTimersByTimeAsync(300);
  expect(events.onFinishing).toHaveBeenCalledOnce();
  expect(stream.stop).toHaveBeenCalledOnce();
  ws.receive({ type: "text", text: " Pilates" });
  ws.receive({ type: "end_text" });
  ws.receive({ type: "end_of_stream" });
  expect(await turn).toBe("Book Pilates");
  expect(ws.close).toHaveBeenCalledOnce();
});

it("automatically finishes after sustained provider inactivity even with background noise", async () => {
  const { ws, events, frame, turn } = await start();
  ws.receive({ type: "ready" });
  const noisyFrame = new Int16Array([800, -800]).buffer;
  frame(noisyFrame);
  ws.receive({ type: "text", text: "What" });
  const quietStep = { type: "step", vad: [{ inactivity_prob: 0.95 }] };
  for (let i = 0; i < 9; i++) {
    frame(noisyFrame);
    ws.receive(quietStep);
    await vi.advanceTimersByTimeAsync(80);
  }
  expect(events.onFinishing).not.toHaveBeenCalled();
  ws.receive({ type: "step", vad: [{ inactivity_prob: 0.1 }] });
  ws.receive({ type: "text", text: "next?" });
  for (let i = 0; i < 14; i++) {
    frame(noisyFrame);
    ws.receive(quietStep);
    await vi.advanceTimersByTimeAsync(80);
  }
  expect(events.onFinishing).toHaveBeenCalledOnce();
  ws.receive({ type: "end_of_stream" });
  expect(await turn).toBe("What next?");
});

it("auto-sends a quiet speaker's transcript even when no frame crosses the energy threshold", async () => {
  const { ws, events, frame, turn } = await start();
  ws.receive({ type: "ready" });
  frame(new Int16Array([50]).buffer);
  ws.receive({ type: "text", text: "Hello" });
  await vi.advanceTimersByTimeAsync(1000);
  expect(events.onFinishing).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(300);
  expect(events.onFinishing).toHaveBeenCalledOnce();
  ws.receive({ type: "end_of_stream" });
  expect(await turn).toBe("Hello");
});

it("ending voice closes the socket and microphone without submitting partial words", async () => {
  const { ws, owner, frame, turn, stream } = await start();
  ws.receive({ type: "ready" });
  frame(new Int16Array([900]).buffer);
  ws.receive({ type: "text", text: "Book" });
  owner.abort();
  expect(await turn).toBe("");
  expect(ws.close).toHaveBeenCalledOnce();
  expect(stream.stop).toHaveBeenCalledOnce();
});

it("distinguishes a ready connection without microphone frames from normal listening", async () => {
  const { ws, events, turn, stream } = await start();
  ws.receive({ type: "ready" });
  const result = expect(turn).rejects.toThrow("No microphone frames arrived");
  await vi.advanceTimersByTimeAsync(12200);
  await result;
  expect(events.onListening).not.toHaveBeenCalled();
  expect(stream.stop).toHaveBeenCalledOnce();
});
