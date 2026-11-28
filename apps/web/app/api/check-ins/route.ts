// Spec 4 — owner: game. Logic in src/server/move-together-check-ins.ts.
import { db } from "@base/db";
import { CheckInResult, CreateCheckIn } from "@base/shared";
import { body, fail, ok } from "@/server/http.ts";
import { checkIn } from "@/server/move-together-check-ins.ts";

export const dynamic = "force-dynamic";

/** 201 for a new check-in, 200 when she was already checked in (nothing changes), 404 or 409 otherwise. */
export async function POST(req: Request) {
  const input = await body(req, CreateCheckIn);
  if (input instanceof Response) return input;
  const r = await checkIn(db(), input);
  return "error" in r ? fail(r.status, r.error) : ok(CheckInResult, r.result, { status: r.created ? 201 : 200 });
}
