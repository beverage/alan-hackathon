// Picks the model provider from the environment. Moving the model is a change of environment values, never of code.
//   anthropic  an Anthropic-compatible endpoint. With a base URL it is the hackathon gateway (Claude on Amazon Bedrock,
//              the team's key): the Qovery challenge's own names HACKATHON_AI_BASE_URL and HACKATHON_AI_KEY work as
//              they are, and MODEL_BASE_URL / MODEL_API_KEY override them. Without one, the direct Anthropic API.
//   bedrock    Bedrock itself, bypassing the gateway. MODEL_API_KEY holds a Bedrock API key, or leave it empty to use
//              the host's AWS credentials. Requests this way don't show on the gateway, so they don't count for the challenge.
//   stub       deterministic answers: tests, local work without a key, the first smoke test.
// MODEL_PROVIDER defaults to anthropic when HACKATHON_AI_KEY is set, otherwise to stub.
import Anthropic from "@anthropic-ai/sdk";
import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { stubProvider, type ModelRequest, type Provider } from "@base/core";

type MessagesClient = {
  messages: {
    create(body: Anthropic.MessageCreateParamsNonStreaming, opts?: { signal?: AbortSignal }): PromiseLike<Anthropic.Message>;
  };
};

export type ModelConfig =
  | { kind: "stub" }
  | { kind: "anthropic"; key: string | undefined; baseURL: string | undefined; model: string }
  | { kind: "bedrock"; key: string | undefined; region: string | undefined; model: string | undefined };

/** The SDK adds /v1/messages itself, so a gateway address given with /v1 (or a trailing slash) is trimmed. */
function gatewayURL(url: string | undefined): string | undefined {
  return url?.trim().replace(/\/+$/, "").replace(/\/v1$/, "") || undefined;
}

/** Reads the provider settings from the environment, without opening anything. */
export function modelConfig(env: Record<string, string | undefined> = process.env): ModelConfig {
  const kind = env.MODEL_PROVIDER || (env.HACKATHON_AI_KEY ? "anthropic" : "stub");
  if (kind === "stub") return { kind };
  if (kind === "anthropic") {
    const baseURL = gatewayURL(env.MODEL_BASE_URL || env.HACKATHON_AI_BASE_URL);
    const model = env.MODEL_NAME || (baseURL ? "claude-sonnet" : "claude-sonnet-5-5");
    return { kind, key: env.MODEL_API_KEY || env.HACKATHON_AI_KEY || undefined, baseURL, model };
  }
  if (kind === "bedrock") return { kind, key: env.MODEL_API_KEY || undefined, region: env.AWS_REGION, model: env.MODEL_NAME };
  throw new Error(`Unknown MODEL_PROVIDER "${kind}" (anthropic | bedrock | stub)`);
}

function content(req: ModelRequest): Anthropic.MessageParam["content"] {
  if (!req.images?.length) return req.prompt;
  return [
    ...req.images.map((i) => ({ type: "image" as const, source: { type: "base64" as const, media_type: i.mediaType, data: i.base64 } })),
    { type: "text" as const, text: req.prompt },
  ];
}

function messagesProvider(name: string, client: MessagesClient, model: string): Provider {
  return {
    name: `${name}:${model}`,
    async generate(req: ModelRequest) {
      const res = await client.messages.create(
        { model, max_tokens: 1024, system: req.system, messages: [{ role: "user", content: content(req) }] },
        { signal: req.signal },
      );
      return res.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
    },
  };
}

let cached: Provider | null = null;

export function provider(): Provider {
  if (cached) return cached;
  const c = modelConfig();
  if (c.kind === "stub") cached = stubProvider();
  else if (c.kind === "bedrock") {
    if (!c.model) throw new Error("MODEL_PROVIDER=bedrock needs MODEL_NAME: the Bedrock model or inference profile id");
    const client = new AnthropicBedrock({ awsRegion: c.region, ...(c.key ? { apiKey: c.key } : {}), maxRetries: 0 });
    cached = messagesProvider("bedrock", client, c.model);
  } else {
    if (!c.key) throw new Error("MODEL_PROVIDER=anthropic needs HACKATHON_AI_KEY (the team key) or MODEL_API_KEY");
    const client = new Anthropic({ apiKey: c.key, baseURL: c.baseURL, maxRetries: 0 });
    cached = messagesProvider(c.baseURL ? "gateway" : "anthropic", client, c.model);
  }
  return cached;
}

/** Tests swap the provider without touching the environment. */
export function setProvider(p: Provider | null): void {
  cached = p;
}
