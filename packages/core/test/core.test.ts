import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { addStubAnswers, extract, now, rank, reply, sentences, setNow, stubProvider, toWall, withClock, type Provider } from "../src/index.ts";

afterEach(() => setNow(null));

describe("clock", () => {
  it("is pinned by setNow and reads as wall clock", () => {
    setNow("2026-12-02T12:25:00");
    expect(now()).toBe("2026-12-02T12:25:00");
  });
  it("isolates a pending clock step from reads outside that step", async () => {
    setNow("2026-12-02T12:25:00");
    const next = withClock("2026-12-02T13:45:00", async () => {
      await Promise.resolve();
      return now();
    });
    expect(now()).toBe("2026-12-02T12:25:00");
    expect(await next).toBe("2026-12-02T13:45:00");
    expect(now()).toBe("2026-12-02T12:25:00");
  });
  it("formats a real date in Paris time without a zone", () => {
    expect(toWall(new Date("2026-12-02T11:25:00Z"))).toBe("2026-12-02T12:25:00");
  });
  it("refuses a malformed time", () => {
    expect(() => setNow("2 Dec, noon")).toThrow();
  });
});

const slow: Provider = { name: "slow", generate: () => new Promise((r) => setTimeout(() => r("late"), 200)) };
const failing: Provider = { name: "down", generate: async () => { throw new Error("503"); } };

describe("extract", () => {
  const schema = z.object({ score: z.number().min(0).max(10) });
  it("returns schema-checked JSON", async () => {
    const r = await extract(stubProvider({ t: '```json\n{"score": 3}\n```' }), { task: "t", instructions: "", input: "", schema, fallback: { score: 0 } });
    expect(r).toEqual({ value: { score: 3 }, source: "model" });
  });
  it("rejects output that fails the schema", async () => {
    const r = await extract(stubProvider({ t: '{"score": 99}' }), { task: "t", instructions: "", input: "", schema, fallback: { score: 0 } });
    expect(r.source).toBe("fallback");
  });
  it("passes images through to the provider", async () => {
    let seen = 0;
    const p: Provider = { name: "spy", generate: async (req) => { seen = req.images?.length ?? 0; return '{"score": 1}'; } };
    await extract(p, { task: "t", instructions: "", input: "", images: [{ mediaType: "image/png", base64: "AAAA" }], schema, fallback: { score: 0 } });
    expect(seen).toBe(1);
  });
  it("falls back on a timeout", async () => {
    const r = await extract(slow, { task: "t", instructions: "", input: "", schema, fallback: { score: 0 }, timeoutMs: 20 });
    expect(r).toMatchObject({ source: "fallback", reason: "timed out after 20 ms" });
  });
});

describe("rank", () => {
  const candidates = [{ id: "a" }, { id: "b" }];
  const base = { task: "r", instructions: "", candidates, constraints: "", fallbackReason: "fixed order" };
  it("keeps the model's order when every item is a candidate", async () => {
    const r = await rank(stubProvider({ r: '{"items":[{"id":"b","reason":"x"},{"id":"a","reason":"y"}]}' }), base);
    expect(r.value.map((i) => i.id)).toEqual(["b", "a"]);
  });
  it("rejects an item that was not a candidate and uses the fixed order", async () => {
    const r = await rank(stubProvider({ r: '{"items":[{"id":"boxing","reason":"x"}]}' }), base);
    expect(r).toEqual({ value: [{ id: "a", reason: "fixed order" }, { id: "b", reason: "fixed order" }], source: "fallback", reason: "not a candidate: boxing" });
  });
  it("uses the fixed order when the provider is down", async () => {
    expect((await rank(failing, base)).source).toBe("fallback");
  });
});

describe("reply and fixed sentences", () => {
  it("falls back when the provider fails", async () => {
    const r = await reply(failing, { task: "x", instructions: "", input: "", fallback: "Sorry, try again." });
    expect(r).toMatchObject({ value: "Sorry, try again.", source: "fallback" });
  });
  it("answers with stub answers that feature modules registered", async () => {
    addStubAnswers({ "feature.hello": "registered answer" });
    const r = await reply(stubProvider(), { task: "feature.hello", instructions: "", input: "", fallback: "-" });
    expect(r.value).toBe("registered answer");
  });
  it("fills fixed sentences from a table, never from the model", () => {
    const say = sentences({ seeDoctor: "Please talk to a doctor, {name}." });
    expect(say("seeDoctor", { name: "Sam" })).toBe("Please talk to a doctor, Sam.");
    expect(() => say("seeDoctor")).toThrow();
  });
});
