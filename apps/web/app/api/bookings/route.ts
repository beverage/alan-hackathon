// STUB: returns fixtures/booking.json — owner: game (spec 3)
import { BookingCreated, CreateBooking } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/booking.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, CreateBooking);
  if (input instanceof Response) return input;
  return fixture(BookingCreated, { ...data, booking: { ...data.booking, ...input } }, { status: 201 });
}
