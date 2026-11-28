// STUB: returns the latest of fixtures/moments.json for this member at now() — owner: ai (companion.md, section 4).
// The real one is moments(member, now) in plain code: at most one moment, none at night, none in incognito, one
// unprompted message a day. It reads the private store. Stepping the demo clock is what makes the companion speak.
import { now } from "@base/core";
import { CurrentMoment } from "@base/shared";
import { fixture } from "@/server/http.ts";
import moments from "@packs/move-together/fixtures/moments.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const t = now();
  // shortcut: the stub never marks a moment answered; the real one stops showing it once she answers.
  const past = moments.filter((m) => m.moment.memberId === id && m.moment.at <= t);
  const last = past.at(-1);
  const today = last && last.moment.at.slice(0, 10) === t.slice(0, 10) ? last.moment : null;
  return fixture(CurrentMoment, { now: t, level: last?.level ?? "carry_on", moment: today });
}
