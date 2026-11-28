// GET /api/members/:id/moment — owner: ai (companion.md, section 4). At most one moment at now(): moments(member, now)
// in plain code decides, with no model call; none at night, none in incognito, one unprompted message a day. It reads
// the private store. Stepping the demo clock is what makes the companion speak.
// STUB fallback: until the private store holds her moments (the history, data lane), it answers from
// fixtures/moments.json, through the same moments().
import { now } from "@base/core";
import { db, isConfigured } from "@base/db";
import { CurrentMoment, Moment, type CareLevel } from "@base/shared";
import { fixture, ok } from "@/server/http.ts";
import { moments, type CompanionMember } from "@/server/move-together-companion.ts";
import { readCompanion } from "@/server/move-together-private.ts";
import fixtures from "@packs/move-together/fixtures/moments.json" with { type: "json" };
import stubMember from "@packs/move-together/fixtures/sharing.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  if (isConfigured()) {
    const read = await readCompanion(db(), id, t);
    if (read?.loaded) return ok(CurrentMoment, { now: t, level: read.level, moment: moments(read.member, t) });
  }
  // shortcut: the stub never marks a moment answered, and its level is the one of the latest fixture moment so far.
  const past = fixtures.filter((m) => m.moment.memberId === id && m.moment.at <= t);
  const member: CompanionMember = {
    id,
    incognito: id === stubMember.id ? stubMember.incognito : false,
    moments: past.map((m) => ({ moment: Moment.parse(m.moment), open: true })),
  };
  const level = (past.at(-1)?.level ?? "carry_on") as CareLevel;
  return fixture(CurrentMoment, { now: t, level, moment: moments(member, t) });
}
