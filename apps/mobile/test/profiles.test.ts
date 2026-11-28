import { expect, it } from "vitest";
import { selectableProfiles } from "../src/lib/profiles.ts";

it("puts the three demo friends first and hides the base member accounts", () => {
  const users = ["u1","lea","nina","u2","sophie","u3","marc","new-member"].map(id => ({ id, name:id, role:"member" as const }));
  expect(selectableProfiles(users).map(u=>u.id)).toEqual(["sophie","marc","lea","nina","new-member"]);
});
