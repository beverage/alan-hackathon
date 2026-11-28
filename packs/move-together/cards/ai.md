# Lane card: ai (proposed: Hlib, until about 16:00)

**Owns:** spec 1 (`draftPlan`, `PATCH /api/plans/:id`, `POST /api/plans/:id/approve`), spec 2 (`rankSessions`, `GET /api/members/:id/sessions`), spec 5 (`readCheckup`, `POST /api/checkups`; the consequences, such as pausing and flagging, are the game lane's), and T3's `writeNudge` wording.

**Starts from**

- `apps/web/src/server/move-together-ai.ts`: the four functions, each one call through `extract` or `reply` with its guard. The guards are: activities in the HAS table as suitable; only candidates, with no health word in a shared reason; the worrying-phrase list always wins; no health word in the friend's nudge. Their fixtures answer with `MODEL_PROVIDER=stub`.
- `apps/web/src/server/move-together-words.ts`: every fixed sentence, `HEALTH_WORDS` and `WORRYING_PHRASES` (both placeholders until a clinician gives us theirs).
- Stub routes: `members/[id]/sessions`, `plans/[id]`, `plans/[id]/approve`, `checkups`.
- Tests: "move-together AI guards" in `apps/web/test/move-together.test.ts`.

**First check to make pass:** spec 2, checks 2 and 4. Sophie's Wednesday list, built from the database (plan filter in plain code, then `rankSessions`), shows the 12:30 Pilates (`c08-s2@2026-12-02`) first with Marc going. *Proven by:* a route test with the stub provider, then one live run.

**Depends on:** the seeded timetable and plan, which exist now. Friend counts need the game lane's bookings (fixtures until then).

**Watch**

- The model suggests, and plain code decides: whether to flag is a rise of 2 or more or `painUp` (spec 5, check 5), never the model.
- Test sets A and B (spec 7, check 6) run in CI with the stub provider. The live run is one call each, by hand.
- After 17:00 no change to a response shape.
