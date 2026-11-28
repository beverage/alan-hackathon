// What one Move Together screen hands the next: the last booking and the last check-in. Kept in memory only.
import type { BookingCreated, CheckInResult } from "@base/shared";

export const last: { booking: BookingCreated | null; checkIn: CheckInResult | null } = { booking: null, checkIn: null };

export const NOTICE = "A hackathon prototype with made-up data. Not a product, not medical advice.";
