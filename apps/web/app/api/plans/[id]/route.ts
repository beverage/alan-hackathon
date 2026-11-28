// STUB: returns fixtures/plan.json with the changes applied — owner: ai (spec 1)
import { Plan, UpdatePlan } from "@base/shared";
import { body, fixture } from "@/server/http.ts";
import data from "@packs/move-together/fixtures/plan.json" with { type: "json" };

export const dynamic = "force-dynamic";

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const input = await body(req, UpdatePlan);
  if (input instanceof Response) return input;
  const { id } = await ctx.params;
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
