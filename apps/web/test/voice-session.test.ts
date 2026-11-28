import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "../app/api/voice/session/route.ts";

const { sql } = vi.hoisted(() => ({ sql: vi.fn() }));
vi.mock("@base/db", () => ({ db: () => sql, isConfigured: () => true }));
const request = (memberId: string, headers?: Record<string, string>) =>
  new Request("http://localhost/api/voice/session", { method: "POST", headers, body: JSON.stringify({ memberId }) });

beforeEach(() => {
  vi.stubEnv("GRADIUM_API_KEY", "test-key");
  sql.mockResolvedValue([{}]);
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("keeps the API key server-side and returns a single uncached token", async () => {
  const session = { token: "short-lived", expires_at: new Date(Date.now() + 60_000).toISOString() };
  const fetch = vi.fn().mockResolvedValue(Response.json({ ...session, ignored: "provider metadata" }));
  vi.stubGlobal("fetch", fetch);
  const response = await POST(request("demo"));
  expect(fetch).toHaveBeenCalledWith("https://api.gradium.ai/api/api-keys/token", expect.objectContaining({ headers: { "x-api-key": "test-key" }, cache: "no-store" }));
  expect(await response.json()).toEqual(session);
  expect(response.headers.get("cache-control")).toBe("no-store");
});

it("rejects the projector and unknown members before minting a token", async () => {
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  sql.mockResolvedValue([]);
  expect((await POST(request("demo", { "x-move-together-surface": "projector" }))).status).toBe(403);
  expect((await POST(request("missing"))).status).toBe(404);
  expect(fetch).not.toHaveBeenCalled();
});

it("limits repeated token requests from the same member", async () => {
  const fetch = vi.fn().mockImplementation(() => Response.json({ token: "single-use", expires_at: new Date(Date.now() + 60000).toISOString() }));
  vi.stubGlobal("fetch", fetch);
  for (let i = 0; i < 12; i++) expect((await POST(request("limited"))).status).toBe(200);
  expect((await POST(request("limited"))).status).toBe(429);
  expect(fetch).toHaveBeenCalledTimes(12);
});
