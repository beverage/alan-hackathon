// STUB: returns fixtures/impact.json (companion.md, section 14). Totals and rates only, never a member id, and it may
// not import the private module. The baseline weeks are written by packs/move-together/impact-baseline.ts.
import { Impact } from "@base/shared";
import { fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/impact.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function GET() {
  return fixture(Impact, data);
}
