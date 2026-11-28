import { db, isConfigured } from "@base/db";
import { SayResult, SayToCompanion } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { voiceTicket } from "@/server/voice-ticket.ts";
import { provider } from "@/server/model.ts";
import { answerSpeech } from "@/server/move-together-speech.ts";

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (req.headers.get("x-move-together-surface") === "projector") return fail(403, "Member access required");
  const input = await body(req, SayToCompanion);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  const result = await answerSpeech(isConfigured() ? db() : null, id, input.text, provider);
  if (!result) return fail(404, `no member ${id}`);
  const key = process.env.GRADIUM_API_KEY;
  if (key) result.voiceTicket = voiceTicket(key, [result.message, ...result.help].join(" "));
  return ok(SayResult, result);
}
