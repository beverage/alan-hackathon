import { afterEach, expect, it, vi } from "vitest";
import { voiceTicket } from "../src/server/voice-ticket.ts";
import { POST } from "../app/api/voice/route.ts";

const request = (text: string, ticket = voiceTicket("test", text)) => new Request("http://localhost/api/voice", {
  method: "POST", body: JSON.stringify({ text, voiceTicket: ticket }),
});

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("rejects empty speech without contacting Gradium", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  expect((await POST(request(""))).status).toBe(400);
  expect(fetch).not.toHaveBeenCalled();
});

it("streams the synthesized reply without caching it", async () => {
  vi.stubEnv("GRADIUM_API_KEY", "test");
  const fetch = vi.fn().mockResolvedValue(new Response("audio"));
  vi.stubGlobal("fetch", fetch);
  const response = await POST(request("Hello"));
  expect(JSON.parse(fetch.mock.calls[0]![1].body).text).toBe("Hello");
  expect(response.headers.get("content-type")).toBe("audio/wav");
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.text()).toBe("audio");
});

it("only synthesizes the reply that was issued", async () => {
  vi.stubEnv("GRADIUM_API_KEY", "test");
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  const response = await POST(request("Different text", voiceTicket("test", "Original reply")));
  expect(response.status).toBe(403);
  expect(fetch).not.toHaveBeenCalled();
});
