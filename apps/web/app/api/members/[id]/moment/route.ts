// Her current moment: moments(member, now) in plain code (companion.md, section 4) — owner: ai.
// At most one moment, none at night, none in incognito, one unprompted a day, none once she has answered it, and
// backing off after her answers (section 12). Stepping the demo clock is what makes the companion speak.
// STUB still: the due moments come from fixtures/moments.json until the private moment table holds them. With a
// database, incognito is read from her member row and her answers from the private store.
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { CurrentMoment, Moment } from "@base/shared";
import { ok } from "@/server/http.ts";
import { moments, readIncognito } from "@/server/move-together-companion.ts";
import { herAnswers } from "@/server/move-together-private.ts";
import fixtures from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  const mine = fixtures.filter((f) => f.moment.memberId === id);
  const due = mine.map((f) => Moment.parse(f.moment));
  const sql = isConfigured() ? db() : null;
  const incognito = sql ? await readIncognito(sql, id) : false;
  const answers = sql ? await herAnswers(sql, id, t) : null; // no store: her history is unknown
  const moment = moments({ id, incognito, due, answers }, t);
  // shortcut: the level is the fixture's for the latest moment that has come; careLevel over her answers replaces it.
  const level = mine.filter((f) => f.moment.at <= t).at(-1)?.level ?? "carry_on";
  return ok(CurrentMoment, { now: t, level: CurrentMoment.shape.level.parse(level), moment });
}
