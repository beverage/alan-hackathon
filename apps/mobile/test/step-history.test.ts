import { expect, it } from "vitest";
import { addSteps, lastWeek, localDay } from "../src/lib/step-history.ts";

it("accumulates steps by device-local day, keeps seven days and leaves missing days empty", () => {
  const now = new Date(2026, 0, 2, 0, 1);
  const days = addSteps({ "2025-12-26": 40, "2025-12-27": 12, "2026-01-02": 5 }, 8, now);
  expect(days).toEqual({ "2025-12-27": 12, "2026-01-02": 13 });
  expect(lastWeek(now).map(localDay)).toEqual(["2025-12-27","2025-12-28","2025-12-29","2025-12-30","2025-12-31","2026-01-01","2026-01-02"]);
});
