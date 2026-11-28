// What one Move Together screen hands the next: the last booking and the last check-in. Kept in memory only.
import type { BookingCreated, CheckInResult } from "@base/shared";

export const last: { booking: BookingCreated | null; checkIn: CheckInResult | null } = { booking: null, checkIn: null };

export const NOTICE = "A hackathon prototype with made-up data. Not a product, not medical advice.";

/** The same words as say("companionLimits") on the server, shown on the companion card. */
export const COMPANION_LIMITS =
  "The companion never names a condition, never interprets a symptom, never mentions medication and never changes your plan.";
