import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { Health } from "@base/shared";
import { ok } from "@/server/http.ts";
import { provider } from "@/server/model.ts";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbState: Health["db"] = "not-configured";
  if (isConfigured()) {
    try {
      await db()`select 1`;
      dbState = "ok";
    } catch {
      dbState = "down";
    }
  }
  let model: string;
  try {
    model = provider().name;
  } catch (e) {
    model = `misconfigured: ${(e as Error).message}`;
  }
  const health: Health = { ok: dbState === "ok", db: dbState, model, now: now(), commit: process.env.APP_COMMIT ?? "local" };
  return ok(Health, health, { status: health.ok ? 200 : 503 });
}
