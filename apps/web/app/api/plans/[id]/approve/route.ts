// STUB: returns fixtures/plan.json, approved by the clinician — owner: ai (spec 1)
import { now } from "@base/core";
import { ApprovePlan, Plan } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/plan.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, ApprovePlan);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  return fixture(Plan, { ...data, id, status: "approved", approvedBy: input.clinicianId, approvedAt: now() });
}
