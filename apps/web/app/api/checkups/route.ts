// STUB: returns fixtures/checkup.json — owner: ai (spec 5; the consequences: game)
import { CheckupResult, CreateCheckup } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/checkup.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const input = await body(req, CreateCheckup);
  if (input instanceof Response) return input;
  return fixture(CheckupResult, { ...data, checkup: { ...data.checkup, ...input } }, { status: 201 });
}
