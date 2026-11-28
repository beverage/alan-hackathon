// Her current moment: moments(member, now) in plain code (companion.md, sections 4 and 12) — owner: ai.
// At most one moment, none at night, none in incognito, one unprompted a day, none once she has answered it, and
// backing off after her answers ("not this one", "not now", not feeling well, two ignored proposals), and memory's
// say over `friend_going` (section 13: recall()'s weights at now()).
// Stepping the demo clock is what makes the companion speak.
// Her moments come from the private store (scripted in the seed for the demo, section 8), and her answers up to now()
// decide what still shows; an older card never comes back in its place. The level is plain code over her stored
// answers (latestCare). Without a database the fixture stands in, so the phone can run against a bare server.
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { CareLevel, CurrentMoment, Moment } from "@base/shared";
import { ok } from "@/server/http.ts";
import { companionMember, moments } from "@/server/move-together-companion.ts";
import { wellbeingStep } from "@/server/morning-agenda.ts";
import { isMorningAgenda, isMemberOnlyCard } from "@/server/private-card.ts";
import { latestCare } from "@/server/move-together-private.ts";
import fixtures from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  if (!isConfigured()) {
    const mine = fixtures.filter((f) => f.moment.memberId === id);
    // no store: her history is unknown, so nothing counts as answered or ignored
    const moment = moments({ id, incognito: false, due: mine.map((f) => Moment.parse(f.moment)), answers: null }, t);
    const level = CareLevel.parse(mine.filter((f) => f.moment.at <= t).at(-1)?.level ?? "carry_on");
    return ok(CurrentMoment, { now: t, level, moment: level === "see_doctor" ? null : moment });
  }
  const sql = db();
  const level = await latestCare(sql, id, t);
  const pick = level === "see_doctor" ? null : moments(await companionMember(sql, id, t), t);
  const privateCheck = pick && isMemberOnlyCard(pick.id) && req.headers.get("x-move-together-surface") === "projector";
  const card = pick && !privateCheck ? Moment.parse(pick) : null;
  if (card && isMorningAgenda(card.id)) {
    const step = await wellbeingStep(sql, id, t);
    if (step) card.text += "\n" + step;
  }
  return ok(CurrentMoment, { now: t, level, moment: card },
    { headers: { "Cache-Control": "private, no-store", Vary: "x-move-together-surface" } });
}
