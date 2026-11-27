// Model settings: the Qovery challenge's gateway names work as given, and a call through a fake gateway has the shape
// the SDK gives it (path, key, model). No network beyond localhost. SDK 1.14 sends the key as a bearer token.
import { createServer, type IncomingMessage } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it, vi } from "vitest";
import { modelConfig, provider, setProvider } from "../src/server/model.ts";

afterEach(() => {
  vi.unstubAllEnvs();
  setProvider(null);
});

describe("model settings", () => {
  it("uses the gateway from the challenge's names alone", () => {
    expect(modelConfig({ HACKATHON_AI_BASE_URL: "https://gw.example/v1/", HACKATHON_AI_KEY: "team-key" })).toEqual({
      kind: "anthropic",
      key: "team-key",
      baseURL: "https://gw.example",
      model: "claude-sonnet",
    });
  });

  it("lets MODEL_* override the challenge's names", () => {
    const c = modelConfig({
      HACKATHON_AI_BASE_URL: "https://gw.example",
      HACKATHON_AI_KEY: "team-key",
      MODEL_BASE_URL: "https://other.example",
      MODEL_API_KEY: "other-key",
      MODEL_NAME: "claude-haiku",
    });
    expect(c).toEqual({ kind: "anthropic", key: "other-key", baseURL: "https://other.example", model: "claude-haiku" });
  });

  it("falls back to the stub without a key, and keeps Bedrock as an explicit choice", () => {
    expect(modelConfig({})).toEqual({ kind: "stub" });
    expect(modelConfig({ MODEL_PROVIDER: "stub", HACKATHON_AI_KEY: "team-key" })).toEqual({ kind: "stub" });
    expect(modelConfig({ MODEL_PROVIDER: "bedrock", MODEL_NAME: "m", AWS_REGION: "eu-west-3", HACKATHON_AI_KEY: "team-key" })).toEqual({
      kind: "bedrock",
      key: undefined, // the gateway key is not a Bedrock key
      region: "eu-west-3",
      model: "m",
    });
    expect(() => modelConfig({ MODEL_PROVIDER: "gpt" })).toThrow(/Unknown MODEL_PROVIDER/);
  });

  it("calls the gateway the way the Anthropic SDK does", async () => {
    let seen: { url?: string; key?: string; body?: { model?: string } } = {};
    const server = createServer(async (req: IncomingMessage, res) => {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      seen = { url: req.url, key: String(req.headers.authorization ?? req.headers["x-api-key"]), body: JSON.parse(raw) };
      res.setHeader("content-type", "application/json");
      res.end(
        JSON.stringify({
          id: "msg_1",
          type: "message",
          role: "assistant",
          model: "claude-sonnet",
          content: [{ type: "text", text: "ok" }],
          stop_reason: "end_turn",
          stop_sequence: null,
          usage: { input_tokens: 1, output_tokens: 1 },
        }),
      );
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    try {
      const { port } = server.address() as AddressInfo;
      vi.stubEnv("MODEL_PROVIDER", "");
      vi.stubEnv("MODEL_BASE_URL", "");
      vi.stubEnv("MODEL_API_KEY", "");
      vi.stubEnv("MODEL_NAME", "");
      vi.stubEnv("HACKATHON_AI_BASE_URL", `http://127.0.0.1:${port}/v1`);
      vi.stubEnv("HACKATHON_AI_KEY", "team-key");
      const p = provider();
      expect(p.name).toBe("gateway:claude-sonnet");
      expect(await p.generate({ task: "t", system: "s", prompt: "ping" })).toBe("ok");
      expect(seen).toEqual({ url: "/v1/messages", key: "Bearer team-key", body: expect.objectContaining({ model: "claude-sonnet" }) });
    } finally {
      server.close();
    }
  });
});
