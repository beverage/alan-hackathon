import { describe, expect, it } from "vitest";
import { ApiCallError, createClient } from "../src/client.ts";

const note = { id: "n1", userId: "u1", text: "hi", reply: "hello", createdAt: "2026-12-02T12:25:00" };

function fakeFetch(status: number, body: unknown): typeof fetch {
  return (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init });
    return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
}
let calls: { url: string; init?: RequestInit }[] = [];

describe("typed client", () => {
  it("checks responses against the schema", async () => {
    calls = [];
    const client = createClient("http://x/", fakeFetch(200, note));
    expect(await client.latestNote()).toEqual(note);
    expect(calls[0]!.url).toBe("http://x/api/notes/latest");
  });

  it("rejects a response that drifted from the contract", async () => {
    const client = createClient("http://x", fakeFetch(200, { ...note, text: 42 }));
    await expect(client.latestNote()).rejects.toThrow();
  });

  it("checks requests before sending them", async () => {
    calls = [];
    const client = createClient("http://x", fakeFetch(200, note));
    await expect(client.createNote({ userId: "u1", text: "   " })).rejects.toThrow();
    expect(calls).toHaveLength(0);
  });

  it("asks for one session by its id, encoded", async () => {
    calls = [];
    const client = createClient("http://x", fakeFetch(404, { error: "no session" }));
    await expect(client.sessionDetail("sophie", "c08-s2@2026-12-02")).rejects.toThrow("no session");
    expect(calls[0]!.url).toBe("http://x/api/members/sophie/sessions/c08-s2%402026-12-02");
  });

  it("surfaces the server's error message", async () => {
    const client = createClient("http://x", fakeFetch(400, { error: "bad input" }));
    await expect(client.notes()).rejects.toEqual(new ApiCallError(400, "bad input"));
  });
});
