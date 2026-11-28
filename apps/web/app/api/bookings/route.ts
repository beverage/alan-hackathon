// Spec 3, check 2 — owner: game. The row is written by book(), the same function the companion's act() calls (check 11).
import { db } from "@base/db";
import { BookingCreated, CreateBooking } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { createBooking } from "@/server/move-together-bookings.ts";

export const dynamic = "force-dynamic";

/** 201 for a new booking, 200 when she had already booked it (nothing changes), 404 or 409 otherwise. */
export async function POST(req: Request) {
  const input = await body(req, CreateBooking);
  if (input instanceof Response) return input;
  const r = await createBooking(db(), input);
  return "error" in r ? fail(r.status, r.error) : ok(BookingCreated, r.result, { status: r.created ? 201 : 200 });
}
