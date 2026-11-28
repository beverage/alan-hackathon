import type { ClinicianView } from "@base/shared";

/** Viewing only (`?sample=first`): the first-approval state, which the stub route does not return. */
export const firstApprovalSample: ClinicianView = {
  member: { id: "sophie", name: "Sophie", role: "member", sharing: true, nudgeFriends: false, incognito: false },
  plan: {
    id: "plan-sophie",
    memberId: "sophie",
    status: "draft",
    limits: ["No lifting over 5 kg", "Stop if pain goes above 6 out of 10"],
    weeklyDose: 3,
    activityTypes: [
      { activityId: "pilates", label: "Pilates", reason: "Builds the deep trunk muscles that support the lower back", source: "HAS, activité physique et lombalgie chronique" },
      { activityId: "walking", label: "Walking", reason: "Low impact, easy to keep up every week", source: "HAS, activité physique et lombalgie chronique" },
      { activityId: "swimming", label: "Swimming", reason: "Moves the back without load", source: "HAS, activité physique et lombalgie chronique" },
    ],
    restDays: ["sun"],
    approvedBy: null,
    approvedAt: null,
  },
  pauses: [],
  weeks: [],
  standsOut: [],
  wearDays: 0,
  shared: [],
};
