import { db, isConfigured } from "@base/db";
import { z } from "zod";
import { body, fail } from "@/server/http.ts";

const requestSchema = z.object({ memberId: z.string().trim().min(1).max(100) });
const tokenSchema = z.object({ token: z.string().min(1), expires_at: z.string() });

// This demo uses a member picker. Bound single-use provider tokens per member and server process.
const issued = new Map<string, number>();
let windowStart = 0;
let total = 0;

export async function POST(req: Request) {
  if (req.headers.get("x-move-together-surface") === "projector") return fail(403, "Member access required");
  const input = await body(req, requestSchema);
  if (input instanceof Response) return input;
  const key = process.env.GRADIUM_API_KEY;
  if (!key || !isConfigured()) return fail(503, "Live transcription is unavailable.");
  try {
    if (!(await db()`select 1 from member where id = ${input.memberId}`).length) return fail(404, "Unknown member.");
    const now = Date.now();
    if (now - windowStart >= 60_000) {
      windowStart = now;
      issued.clear();
      total = 0;
    }
    const count = issued.get(input.memberId) ?? 0;
    if (total >= 30 || count >= 12) return fail(429, "Voice is busy. Try again shortly.");
    issued.set(input.memberId, count + 1);
    total++;

    const response = await fetch("https://api.gradium.ai/api/api-keys/token", {
      headers: { "x-api-key": key }, cache: "no-store",
      signal: AbortSignal.any([req.signal, AbortSignal.timeout(8000)]),
    });
    if (!response.ok) return fail(502, "Live transcription is unavailable.");
    const session = tokenSchema.safeParse(await response.json());
    if (!session.success || !(Date.parse(session.data.expires_at) > Date.now())) {
      return fail(502, "Live transcription is unavailable.");
    }
    return Response.json(session.data, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "Live transcription is unavailable.");
  }
}
