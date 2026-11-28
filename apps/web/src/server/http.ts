// Every route checks its input and its output against a schema from @base/shared.
import { z } from "zod";

export function ok<T>(schema: z.ZodType<T>, data: T, init?: ResponseInit): Response {
  return Response.json(schema.parse(data), init);
}

/** For a stub route: checks a fixture against the route's schema, then returns it like `ok`. */
export function fixture<T>(schema: z.ZodType<T>, data: unknown, init?: ResponseInit): Response {
  return ok(schema, schema.parse(data), init);
}

export function fail(status: number, error: string, issues?: unknown): Response {
  return Response.json({ error, issues }, { status });
}

/** Parses a JSON body; returns a 400 Response instead of throwing. */
export async function body<T>(req: Request, schema: z.ZodType<T>): Promise<T | Response> {
  const raw: unknown = await req.json().catch(() => undefined);
  const parsed = schema.safeParse(raw);
  return parsed.success ? parsed.data : fail(400, "invalid request", z.treeifyError(parsed.error));
}
