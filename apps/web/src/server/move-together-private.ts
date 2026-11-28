// The private store (packs/move-together/companion.md, section 3): her wearable data, the companion's moments and
// memory, her feeling scores and her answers. The only module that reads or writes the private_* tables.
// Who may import it: the member's own routes (app/api/members/[id]/...) and the demo reset. Nothing a friend, a club
// screen or a clinician page reaches may import it, directly or through another module: test/move-together.test.ts
// walks the imports to check. Today it lives on the server, beside the rest, because the data is made up.
// Never write "everything stays on the device": the model runs in the cloud through the gateway.

export const PRIVATE_TABLES = [
  "private_profile",
  "private_wearable_day",
  "private_signal",
  "private_moment",
  "private_answer",
  "private_memory",
  "private_mandate",
  "private_action",
] as const;
