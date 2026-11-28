import { afterEach, expect, it, vi } from "vitest";
import { POST } from "../app/api/voice/transcribe/route.ts";

function request(wav = true) {
  const bytes = Buffer.alloc(524);
  if (wav) {
    bytes.write("RIFF", 0);
    bytes.write("WAVEfmt ", 8);
    bytes.writeUInt16LE(1, 20);
    bytes.writeUInt16LE(1, 22);
    bytes.writeUInt32LE(24000, 24);
    bytes.writeUInt16LE(16, 34);
    bytes.write("data", 36);
    bytes.writeUInt32LE(bytes.length - 44, 40);
  }
  const form = new FormData();
  form.set("audio", new Blob([bytes], { type: "audio/wav" }), "turn.wav");
  return new Request("http://localhost/api/voice/transcribe", { method: "POST", body: form });
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("posts raw WAV and returns only the recognized words", async () => {
  vi.stubEnv("GRADIUM_API_KEY", "test");
  const fetch = vi.fn().mockResolvedValue(new Response('{"type":"text","text":"My"}\n{"type":"end_text"}\n{"type":"text","text":" goal"}\n'));
  vi.stubGlobal("fetch", fetch);
  const response = await POST(request());
  expect(await response.json()).toEqual({ text: "My goal" });
  expect(fetch.mock.calls[0]![1]).toMatchObject({ headers: { "Content-Type": "audio/wav", "x-api-key": "test" }, body: expect.any(Blob) });
  expect(response.headers.get("cache-control")).toBe("no-store");
});

it("rejects invalid recordings before contacting Gradium", async () => {
  vi.stubEnv("GRADIUM_API_KEY", "test");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await POST(request(false))).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});

it("discards partial text when the provider reports an error", async () => {
  vi.stubEnv("GRADIUM_API_KEY", "test");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response('{"type":"text","text":"Book"}\n{"type":"error"}')));
  expect((await POST(request())).status).toBe(502);
});
