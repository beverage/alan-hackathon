// Her current moment: moments(member, now) in plain code (companion.md, section 4) — owner: ai.
// At most one moment, none at night, none in incognito. Stepping the demo clock is what makes the companion speak.
// STUB still: the due moments come from fixtures/moments.json until the private moment table holds them, and the
// stub never marks a moment answered (the real one stops showing it once she answers). Incognito is read from her
// member row when there is a database.
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { CurrentMoment, Moment } from "@base/shared";
import { ok } from "@/server/http.ts";
import { moments, readIncognito } from "@/server/move-together-companion.ts";
import fixtures from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  const mine = fixtures.filter((f) => f.moment.memberId === id);
  const due = mine.map((f) => Moment.parse(f.moment));
  const incognito = isConfigured() ? await readIncognito(db(), id) : false;
  const moment = moments({ id, incognito, due }, t);
  // shortcut: the level is the fixture's for the latest moment that has come; careLevel over her answers replaces it.
  const level = mine.filter((f) => f.moment.at <= t).at(-1)?.level ?? "carry_on";
  return ok(CurrentMoment, { now: t, level: CurrentMoment.shape.level.parse(level), moment });
}
