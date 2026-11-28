// Her sessions for a day, best first (spec 2) — owner: ai. Plain code filters by her plan, care level, calendar and
// memory, and sets the fixed order (move-together-sessions.ts); the model only reorders and words the reasons, and
// any answer that fails the guard, or a slow or failing model, leaves the fixed order. Without a database the fixture
// stands in, so the phone can run against a bare server.
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { SessionList } from "@base/shared";
import { fixture, ok } from "@/server/http.ts";
import { provider } from "@/server/model.ts";
import { sessionsFor } from "@/server/move-together-sessions.ts";
import data from "@packs/move-together/fixtures/sessions.json" with { type: "json" };

export const dynamic = "force-dynamic";

/** ?date=YYYY-MM-DD, today when missing. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  if (!isConfigured()) return fixture(SessionList, data);
  const { id } = await ctx.params;
  const t = now();
  const asked = new URL(req.url).searchParams.get("date");
  const date = asked && /^\d{4}-\d{2}-\d{2}$/.test(asked) ? asked : t.slice(0, 10);
  return ok(SessionList, await sessionsFor(db(), provider(), id, date, t));
}
