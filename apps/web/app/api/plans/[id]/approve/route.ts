import { db, isConfigured } from "@base/db";
import { approvePlan } from "@/server/move-together-plans.ts";
import { now } from "@base/core";
import { ApprovePlan, Plan } from "@base/shared";
import { body, fail, fixture, ok } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/plan.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, ApprovePlan);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  if (isConfigured()) {
    const result = await approvePlan(db(), id, input.clinicianId);
    return "plan" in result ? ok(Plan, result.plan) : fail(result.status, result.error);
  }
  return fixture(Plan, { ...data, id, status: "approved", approvedBy: input.clinicianId, approvedAt: now() });
}
