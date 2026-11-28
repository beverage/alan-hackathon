// The booking row is real, through book(), the same function the companion's act() calls (check 11). The rest of the
// answer is still fixtures/booking.json — owner: game (spec 3).
// shortcut: friendsGoing, the Berries quote and the price are the fixture's; replace with queries for spec 3.
import { db } from "@base/db";
import { BookingCreated, CreateBooking } from "@base/shared";
import { body, fail, fixture } from "@/server/http.ts";
import { book } from "@/server/move-together-bookings.ts";
import data from "@packs/move-together/fixtures/booking.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, CreateBooking);
  if (input instanceof Response) return input;
  const made = await book(db(), input.memberId, input.sessionId);
  if (!made) return fail(404, `no member ${input.memberId} or session ${input.sessionId}`);
  return fixture(BookingCreated, { ...data, booking: made.booking }, { status: made.created ? 201 : 200 });
}
