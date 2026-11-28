// STUB: returns fixtures/check-in.json — owner: game (spec 4)
import { CheckInResult, CreateCheckIn } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/check-in.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, CreateCheckIn);
  if (input instanceof Response) return input;
  return fixture(CheckInResult, { ...data, checkIn: { ...data.checkIn, memberId: input.memberId, method: input.method } }, { status: 201 });
}
