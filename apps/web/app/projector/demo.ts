// Sample data for viewing the three states: /projector?demo=empty|here|together. Used only for viewing; the API shape is unchanged.
import type { ProjectorCurrent } from "@base/shared";

const session = {
  id: "c08-s2@2026-12-02",
  name: "Pilates Collective Republique",
  area: "Republique, 3e",
  start: "12:30",
  end: "13:15",
};
const base = { session, code: "731904", link: "/c/c08-s2" };

export const demoSamples: Record<"empty" | "here" | "together", ProjectorCurrent> = {
  empty: { ...base, checkedIn: [], together: null },
  here: {
    ...base,
    checkedIn: [
      { name: "Marc", at: "2026-12-02T12:24:00" },
      { name: "Léa", at: "2026-12-02T12:26:00" },
    ],
    together: null,
  },
  together: {
    ...base,
    checkedIn: [
      { name: "Marc", at: "2026-12-02T12:24:00" },
      { name: "Léa", at: "2026-12-02T12:26:00" },
    ],
    together: { names: ["Marc", "Léa"], streakWeeks: 4, berries: 30 },
  },
};

// With ?demo=…, the stream shows the sample companion log too.
export { default as demoLog } from "@packs/move-together/fixtures/actions.json" with { type: "json" };
