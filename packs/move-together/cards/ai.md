# Lane card: ai, the companion (proposed: Hlib until about 16:00, then Alex)

**Owns:** challenge 1, the companion (`companion.md`, sections 4, 5 and 8): `moments(member, now)` in plain code, answering a moment, the memory and its weights, `readFeedback`, `wordMoment`, the doctor boundary (`careLevel`, the red-flag and ease-off lists), and `rankSessions` for what the companion proposes. Also spec 1 (`draftPlan`, plan edit and approval) and `writeNudge`'s wording.

**Starts from**

- Stub routes, all under the member's own id: `members/[id]/moment` (picks from `fixtures/moments.json` by the demo clock), `members/[id]/answers` (already runs the real `careLevel`), `members/[id]/memory` and `members/[id]/memory/[lineId]`, `members/[id]/sessions`; and `plans/[id]`, `plans/[id]/approve`.
- `apps/web/src/server/move-together-ai.ts`: `readFeedback`, `readIntent` (what she says, for the `say` route; nice to have beyond the buttons), `wordMoment` (writes with blanks such as `{friend}`, so no name reaches the model), `rankSessions`, `draftPlan`, `writeNudge`, each with its guard. Fixtures answer with `MODEL_PROVIDER=stub`.
- `apps/web/src/server/move-together-words.ts`: the fixed sentences (a fallback line per moment, the doctor lines), `careLevel()`, `RED_FLAG_PHRASES`, `EASE_OFF_WORDS`, `COMPANION_NEVER`.
- `apps/web/src/server/move-together-private.ts`: put every read and write of the `private_*` tables here (moments, answers, memory, her signals and wearable days).
- New: `apps/web/src/server/move-together-companion.ts` for `moments()` and the memory weights, with unit tests. Only the member's routes may import it.

**First check to make pass:** `companion.md` check 1. `moments(member, now)` returns at most one moment, none at night (proposed: 21:00 to 08:00) and none in incognito, from the database. Then check 2 against the database: the demo's seven steps give the cards in order. *Proven by:* unit tests with a moved clock, then a route test, then the phones.

**Depends on:** the data lane's private tables and history (fixtures until then); the game lane's bookings for "a friend is going" and for booking on a yes.

**Watch**

- The model suggests, plain code decides. A red flag comes from the phrase list only, never from the model, and always gets the fixed sentences with no proposal. The lists are drafts until a clinician confirms them.
- The model receives one moment at a time, with no name and no id, and never writes what another person reads.
- `moments()` asks `backOff()` (`apps/web/src/server/move-together-backoff.ts`, plain code, already tested) before proposing: nothing before `quietUntil`, no dot while `silent`, `lessOf` lowers those activities in the ranking, `askWhy` gives the `two_declines` moment, `again` a "not now" proposal coming back once. Feed it her moments and answers from the private store, with `status` `ignored` once a proposal lapses unanswered.
- The companion acts only through `act()` and `decide()` (Alex's lane, `companion.md` section 12). A moment carries the `action` a yes triggers.
- After 17:00 no change to a response shape.
