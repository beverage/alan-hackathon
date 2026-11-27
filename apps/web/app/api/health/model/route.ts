// One real call through the configured provider, so the bootstrap (and anyone) can prove the deployed server reaches
// the model with its own key and region. Costs a few tokens; not polled.
import { reply } from "@base/core";
import { provider } from "@/server/model.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  const started = Date.now();
  let name = "misconfigured";
  try {
    const p = provider();
    name = p.name;
    const r = await reply(p, { task: "health.ping", instructions: "Answer with the single word: ok", input: "ping", fallback: "fallback" });
    const ok = r.source === "model";
    return Response.json({ ok, provider: name, source: r.source, reason: r.reason ?? null, ms: Date.now() - started }, { status: ok ? 200 : 503 });
  } catch (e) {
    return Response.json({ ok: false, provider: name, source: "error", reason: (e as Error).message, ms: Date.now() - started }, { status: 503 });
  }
}
