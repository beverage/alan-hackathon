// The companion's moment engine (packs/move-together/companion.md, section 4): plain code decides whether there is a
// moment and which one. No model call here, no database: the caller reads her moments from the private store
// (move-together-private.ts) and passes them in, so this stays a pure function of what she has and the clock.
// Owner: the ai lane (cards/ai.md). Only the member's own routes (/api/members/[id]/...) may import it.
import type { Sql } from "@base/db";
import type { Member, Moment } from "@base/shared";

/** Her incognito switch, from the member row (server data, not the private store). False when she is unknown. */
export async function readIncognito(sql: Sql, memberId: string): Promise<boolean> {
  const [m] = await sql<{ incognito: boolean }[]>`select incognito from member where id = ${memberId}`;
  return m?.incognito ?? false;
}

/** Quiet hours (*proposed*): the companion says nothing unprompted from 21:00 until 08:00. */
export const NIGHT_FROM = "21:00";
export const DAY_FROM = "08:00";

/** What moments() needs to know about her: who she is, whether incognito is on, and the moments plain code's
 *  triggers have produced for her that she has not answered yet, from the private store. */
export type CompanionMember = Pick<Member, "id" | "incognito"> & { due: readonly Moment[] };

/** True from NIGHT_FROM until DAY_FROM. `now` is wall clock, "YYYY-MM-DDTHH:mm:ss". */
export function isNight(now: string): boolean {
  const hhmm = now.slice(11, 16);
  return hhmm >= NIGHT_FROM || hhmm < DAY_FROM;
}

/** At most one moment: none at night, none in incognito. Otherwise the latest of her due moments that has come by
 *  `now` on the same day, so stepping the demo clock is what makes the companion speak. A moment from an earlier day
 *  is not carried over. Moments of another member are ignored. */
export function moments(member: CompanionMember, now: string): Moment | null {
  if (member.incognito || isNight(now)) return null;
  const today = now.slice(0, 10);
  let pick: Moment | null = null;
  for (const m of member.due) {
    if (m.memberId !== member.id || m.at > now || m.at.slice(0, 10) !== today) continue;
    if (!pick || m.at >= pick.at) pick = m;
  }
  return pick;
}
