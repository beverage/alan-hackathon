// The model layer: one provider interface, and three generic calls on top of it.
// Every call has a timeout and a fallback, and plain code checks what comes back. The model suggests; code decides.
import { z } from "zod";

/** An image the model reads with the prompt (both Bedrock models at the hack read images). */
export type ImageInput = { mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif"; base64: string };
export type ModelRequest = { task: string; system: string; prompt: string; images?: ImageInput[]; signal?: AbortSignal };
export interface Provider {
  readonly name: string;
  generate(req: ModelRequest): Promise<string>;
}

export type Result<T> = { value: T; source: "model" | "fallback"; reason?: string };

export const TIMEOUT_MS = 8000;

async function withTimeout(provider: Provider, req: Omit<ModelRequest, "signal">, ms: number): Promise<string> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      ctrl.abort();
      reject(new Error(`timed out after ${ms} ms`));
    }, ms);
  });
  try {
    return await Promise.race([provider.generate({ ...req, signal: ctrl.signal }), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  const raw = (fenced?.[1] ?? text).trim();
  return JSON.parse(raw);
}

const jsonRules = (schema: z.ZodType) =>
  `Answer with JSON only, no prose, matching this JSON Schema:\n${JSON.stringify(z.toJSONSchema(schema))}`;

/** Text (and images, e.g. a photo of a document) in, schema-checked JSON out. Output that fails the schema is rejected. */
export async function extract<T>(
  provider: Provider,
  opts: { task: string; instructions: string; input: string; images?: ImageInput[]; schema: z.ZodType<T>; fallback: T; timeoutMs?: number },
): Promise<Result<T>> {
  try {
    const text = await withTimeout(
      provider,
      { task: opts.task, system: `${opts.instructions}\n\n${jsonRules(opts.schema)}`, prompt: opts.input, images: opts.images },
      opts.timeoutMs ?? TIMEOUT_MS,
    );
    return { value: opts.schema.parse(parseJson(text)), source: "model" };
  } catch (e) {
    return { value: opts.fallback, source: "fallback", reason: (e as Error).message };
  }
}

const Ranked = z.object({ items: z.array(z.object({ id: z.string(), reason: z.string() })) });
export type RankedItem = { id: string; reason: string };

/** Candidates and constraints in, an ordered list with reasons out. Any item that was not a candidate rejects the
 *  whole answer, and the fixed order (the candidates as given) is used instead. */
export async function rank(
  provider: Provider,
  opts: {
    task: string;
    instructions: string;
    candidates: { id: string; [key: string]: unknown }[];
    constraints: string;
    fallbackReason: string;
    timeoutMs?: number;
  },
): Promise<Result<RankedItem[]>> {
  const fixedOrder = opts.candidates.map((c) => ({ id: c.id, reason: opts.fallbackReason }));
  const ids = new Set(opts.candidates.map((c) => c.id));
  const answer = await extract(provider, {
    task: opts.task,
    instructions: opts.instructions,
    input: `Constraints:\n${opts.constraints}\n\nCandidates:\n${JSON.stringify(opts.candidates)}`,
    schema: Ranked,
    fallback: { items: [] },
    timeoutMs: opts.timeoutMs,
  });
  if (answer.source === "fallback") return { value: fixedOrder, source: "fallback", reason: answer.reason };
  const unknown = answer.value.items.find((i) => !ids.has(i.id));
  if (unknown) return { value: fixedOrder, source: "fallback", reason: `not a candidate: ${unknown.id}` };
  if (new Set(answer.value.items.map((i) => i.id)).size !== answer.value.items.length)
    return { value: fixedOrder, source: "fallback", reason: "duplicate item" };
  return { value: answer.value.items, source: "model" };
}

/** One guarded reply. Fixed sentences (safety lines, refusals) never come from here: use `sentences()`. */
export async function reply(
  provider: Provider,
  opts: { task: string; instructions: string; input: string; fallback: string; maxLength?: number; timeoutMs?: number },
): Promise<Result<string>> {
  try {
    const text = (
      await withTimeout(provider, { task: opts.task, system: opts.instructions, prompt: opts.input }, opts.timeoutMs ?? TIMEOUT_MS)
    ).trim();
    if (!text) throw new Error("empty reply");
    if (text.length > (opts.maxLength ?? 600)) throw new Error("reply too long");
    return { value: text, source: "model" };
  } catch (e) {
    return { value: opts.fallback, source: "fallback", reason: (e as Error).message };
  }
}

/** Fixed sentences come from a template file, never from the model. `{name}` placeholders are filled in. */
export function sentences<K extends string>(table: Record<K, string>) {
  return (key: K, vars: Record<string, string | number> = {}) =>
    table[key].replace(/\{(\w+)\}/g, (_, v: string) => {
      if (!(v in vars)) throw new Error(`missing "${v}" for sentence "${key}"`);
      return String(vars[v]);
    });
}

type StubAnswer = string | ((req: ModelRequest) => string);
const registered: Record<string, StubAnswer> = {};

/** Feature modules register their stub answers (usually their fixtures) by task name, so MODEL_PROVIDER=stub
 *  works for every feature without touching the provider. */
export function addStubAnswers(answers: Record<string, StubAnswer>): void {
  Object.assign(registered, answers);
}

/** Deterministic provider for tests, demos without a key, and the first smoke test. */
export function stubProvider(answers: Record<string, StubAnswer> = {}): Provider {
  return {
    name: "stub",
    async generate(req) {
      const a = answers[req.task] ?? registered[req.task];
      if (a === undefined) return `stub reply to: ${req.prompt.slice(0, 80)}`;
      return typeof a === "function" ? a(req) : a;
    },
  };
}
