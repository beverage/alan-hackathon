// The moment engine (packs/move-together/companion.md, section 4). Plain code decides whether the companion speaks and
// with which moment; no model call here (wordMoment only words a moment, elsewhere). Pure: no database and no clock
// read. The caller passes the member, her open moments from the private store (move-together-private.ts) and now().
// Only the member's own routes (app/api/members/[id]/...) may import this module: it handles her moments from the private store.
import type { Member, Moment } from "@base/shared";

/** Quiet hours, wall clock: nothing from 21:00 until 08:00 (companion.md, check 1; proposed hours). */
export const QUIET_FROM_HOUR = 21;
export const QUIET_UNTIL_HOUR = 8;

/** What moments() needs to know about her: who she is, whether she is in incognito, and her open moments. */
export type CompanionMember = Pick<Member, "id" | "incognito"> & { open: Moment[] };

/** True between 21:00 and 08:00. `now` is wall clock, `YYYY-MM-DDTHH:mm:ss`. */
export function isQuietHour(now: string): boolean {
  const hour = Number(now.slice(11, 13));
  return hour >= QUIET_FROM_HOUR || hour < QUIET_UNTIL_HOUR;
}

/** At most one moment at `now`: none in incognito, none at night. Otherwise the latest of her moments that is due
 *  today (at or before `now`, same day), or null. Moments for another member are ignored. */
export function moments(member: CompanionMember, now: string): Moment | null {
  if (member.incognito) return null;
  if (isQuietHour(now)) return null;
  const today = now.slice(0, 10);
  let latest: Moment | null = null;
  for (const m of member.open) {
    if (m.memberId !== member.id || m.at > now || m.at.slice(0, 10) !== today) continue;
    if (!latest || m.at >= latest.at) latest = m;
  }
  return latest;
}
