import { db, isConfigured } from "@base/db";
import { editPlan } from "@/server/move-together-plans.ts";
import { Plan, UpdatePlan } from "@base/shared";
import { body, fail, fixture, ok } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/plan.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, UpdatePlan);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
  if (isConfigured()) {
    const result = await editPlan(db(), id, input);
    return "plan" in result ? ok(Plan, result.plan) : fail(result.status, result.error);
  }
  const activityTypes = input.activityIds ? data.activityTypes.filter((a) => input.activityIds!.includes(a.activityId)) : data.activityTypes;
  return fixture(Plan, {
    ...data,
    id,
    status: "draft",
    weeklyDose: input.weeklyDose ?? data.weeklyDose,
    limits: input.limits ?? data.limits,
    activityTypes,
  });
}
