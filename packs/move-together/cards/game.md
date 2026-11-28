# Lane card: game (proposed: Sundar, with Alex on specs 3 and 4)

**Owns:** spec 3 (bookings, friendships, sharing, Home, profile, `shouldNotify`), spec 4 (check-ins, `rewardFor`, `advanceStreaks`, pauses, the ledger), the consequences of a check-up (spec 5, check 2), T4 (`GET /api/fairplay`) and T5 (the clinician summary in `GET /api/clinician/members/:id`).

**Starts from**

- Stub routes: `bookings`, `check-ins`, `pauses`, `friendships`, `members/[id]/home`, `members/[id]/profile`, `members/[id]/sharing`, `clinician/members/[id]`, `fairplay`. Each validates its body and returns its fixture. Replace the fixture with a function in `apps/web/src/server/`, as `notes.ts` does.
- New: `apps/web/src/server/move-together-game.ts` for the pure functions (`rewardFor`, `advanceStreaks`, `shouldNotify`, the "stands out" rules), with a unit test for each.
- Tables: `booking`, `check_in`, `pair_streak`, `pause`, `ledger_entry`, `invitation`, `flag`, `fairplay_stat` in `packs/move-together/schema.sql`.

**First check to make pass:** spec 4, checks 3 and 4, as unit tests. The Berries are 10 times the highest multiplier present, with nothing beyond the dose, and the screens' case gives 42. A pair at ×1.5 is paid ×1.5 and shows "next week ×1.6". Then check 1: a route test with the demo clock, where a check-in counts only from 15 minutes before the start until the end.

**Depends on:** the data lane calls `rewardFor` and `advanceStreaks` on the history, so publish them first (proposed: 13:00). The screens lane reads the response shapes as they are now.

**Watch**

- No route that a friend, the club or the club screen uses returns a reason (spec 4, check 8). The `Pause` record holds the reason, `FriendStatus` doesn't.
- Fair play reads `fairplay_stat`, never the plan file's numbers. "Stands out" is fixed rules, not the model (T5).
- Marc's own slow week also fires (review note 8). The proposal is one nudge per pair per week, to the friend of the member with the lower ratio.
