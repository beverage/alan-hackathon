// Her current moment: moments(member, now) in plain code (companion.md, section 4) — owner: ai.
// At most one moment, none at night, none in incognito. Stepping the demo clock is what makes the companion speak.
// Her moments come from the private store (scripted in the seed for the demo, section 8), and a card she has answered
// by now() stops showing; an older one never comes back in its place. The level is plain code over her stored answers
// (latestCare). Without a database the fixture stands in, so the phone can run against a bare server.
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { CareLevel, CurrentMoment, Moment } from "@base/shared";
import { ok } from "@/server/http.ts";
import { moments, readIncognito } from "@/server/move-together-companion.ts";
import { dueMoments, latestCare } from "@/server/move-together-private.ts";
import fixtures from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  if (!isConfigured()) {
    const mine = fixtures.filter((f) => f.moment.memberId === id);
    const moment = moments({ id, incognito: false, due: mine.map((f) => Moment.parse(f.moment)) }, t);
    const level = CareLevel.parse(mine.filter((f) => f.moment.at <= t).at(-1)?.level ?? "carry_on");
    return ok(CurrentMoment, { now: t, level, moment });
  }
  const sql = db();
  const due = await dueMoments(sql, id, t);
  const pick = moments({ id, incognito: await readIncognito(sql, id), due }, t);
  const open = pick && !due.find((m) => m.id === pick.id)?.answered ? Moment.parse(pick) : null;
  return ok(CurrentMoment, { now: t, level: await latestCare(sql, id, t), moment: open });
}
