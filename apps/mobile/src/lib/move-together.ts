// What one Move Together screen hands the next: the last booking and the last check-in. Kept in memory only.
// Also the small wording helpers the screens share (plain code, no locale lookup: times are wall clock).
import type { BookingCreated, CheckInResult, PauseReason } from "@base/shared";

export const last: { booking: BookingCreated | null; checkIn: CheckInResult | null } = { booking: null, checkIn: null };

export const NOTICE = "A hackathon prototype with made-up data. Not a product, not medical advice.";

/** The same words as say("companionLimits") on the server, shown on the companion card. */
export const COMPANION_LIMITS =
  "The companion never names a condition, never interprets a symptom, never mentions medication and never changes your plan.";

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** "2026-12-02" or "2026-12-02T12:25:00" → "Wednesday 2 December". */
export function longDate(wall: string): string {
  const [y, m, d] = wall.slice(0, 10).split("-").map(Number) as [number, number, number];
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${d} ${MONTHS[m - 1]}`;
}

/** "2026-12-02T12:27:00" → "12:27". */
export const clock = (wall: string) => wall.slice(11, 16);

/** ["Marc"] → "Marc"; ["Marc", "Léa"] → "Marc and Léa"; three or more → "A, B and C". */
export function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

/** 0 → "Free", 12 → "12 €". */
export const price = (eur: number) => (eur === 0 ? "Free" : `${eur} €`);

/** A club sticker's QR carries a link ending in /c/<pattern id>. Returns the pattern id, or null for any other code. */
export function stickerPattern(scanned: string): string | null {
  const m = /(?:^|\/)c\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/.exec(scanned.trim());
  return m ? m[1]! : null;
}

/** The dated session a pattern gives on the day of `now` (the seed names them `<pattern>@<YYYY-MM-DD>`). */
export const sessionIdFor = (pattern: string, now: string) => `${pattern}@${now.slice(0, 10)}`;

/** The link a member's QR carries: <web address>/f/<their 6-digit code>. */
export const friendLink = (base: string, code: string) => `${base.replace(/\/+$/, "")}/f/${code}`;

/** A friend's QR carries a link ending in /f/<6 digits>. Returns the code, or null for any other code. */
export function friendCode(scanned: string): string | null {
  const m = /(?:^|\/)f\/(\d{6})\/?(?:[?#].*)?$/.exec(scanned.trim());
  return m ? m[1]! : null;
}

/** The reasons she can give for a paused week (spec 4), "No reason" first. Only she sees her pick, on her phone. */
export const PAUSE_REASONS: [PauseReason | null, string][] = [
  [null, "No reason"],
  ["busy", "A busy week at work or with family"],
  ["away", "Away on travel or holiday"],
  ["no_time", "No time that worked for us"],
  ["alone", "Wanted to go alone"],
  ["club_closed", "Club closed or session cancelled"],
  ["full", "Session full"],
  ["weather", "Bad weather"],
  ["unwell", "Unwell, injured or on sick leave"],
  ["pain", "Pain"],
];
