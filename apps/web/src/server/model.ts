// Picks the model provider from MODEL_PROVIDER. Moving the model is a change of environment values, never of code.
//   bedrock    Claude on Amazon Bedrock, the hackathon's model (mandatory for the submission). MODEL_API_KEY holds the
//              team's AI key (a Bedrock API key), or leave it empty to use the host's AWS credentials.
//   anthropic  an Anthropic-compatible endpoint: the direct API, or a gateway if MODEL_BASE_URL is set.
//   stub       deterministic answers (default): tests, local work without a key, the first smoke test.
import Anthropic from "@anthropic-ai/sdk";
import { AnthropicBedrock } from "@anthropic-ai/bedrock-sdk";
import { stubProvider, type ModelRequest, type Provider } from "@base/core";

type MessagesClient = {
  messages: {
    create(body: Anthropic.MessageCreateParamsNonStreaming, opts?: { signal?: AbortSignal }): PromiseLike<Anthropic.Message>;
  };
};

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
  const kind = process.env.MODEL_PROVIDER || "stub";
  const key = process.env.MODEL_API_KEY || undefined;
  if (kind === "stub") cached = stubProvider();
  else if (kind === "bedrock") {
    const model = process.env.MODEL_NAME;
    if (!model) throw new Error("MODEL_PROVIDER=bedrock needs MODEL_NAME: the Bedrock model or inference profile id from the team space");
    const client = new AnthropicBedrock({ awsRegion: process.env.AWS_REGION, ...(key ? { apiKey: key } : {}), maxRetries: 0 });
    cached = messagesProvider("bedrock", client, model);
  } else if (kind === "anthropic") {
    if (!key) throw new Error("MODEL_PROVIDER=anthropic needs MODEL_API_KEY");
    const client = new Anthropic({ apiKey: key, baseURL: process.env.MODEL_BASE_URL || undefined, maxRetries: 0 });
    cached = messagesProvider("anthropic", client, process.env.MODEL_NAME || "claude-sonnet-5-5");
  } else throw new Error(`Unknown MODEL_PROVIDER "${kind}" (bedrock | anthropic | stub)`);
  return cached;
}

/** Tests swap the provider without touching the environment. */
export function setProvider(p: Provider | null): void {
  cached = p;
}
