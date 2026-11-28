import { describe, expect, it } from "vitest";
import { pickPlan, shortDate } from "../app/clinician/[id]/plan-view";
import { firstApprovalSample } from "../app/clinician/[id]/samples";

describe("clinician plan view", () => {
  const draft = firstApprovalSample.plan;
  it("local approval wins over the polled plan", () => {
    const approved = { ...draft, status: "approved" as const, approvedBy: "claire", approvedAt: "2026-10-29T09:10:00" };
    expect(pickPlan(approved, draft).status).toBe("approved");
    expect(pickPlan(null, draft).status).toBe("draft");
  });
  it("formats a wall-clock date", () => {
    expect(shortDate("2026-10-29T09:10:00")).toBe("29 Oct");
  });
});
