# Lane card: game, and everything not handed out yet (Alex)

Alex holds this lane and hands parts of it out as people become free. Take a part by telling Alex, then say so in the team chat.

**Owns:** challenge 2 (`companion.md`, sections 6 and 7): bookings, friendships, sharing, "Friends may nudge me" and incognito, Home and profile (spec 3); check-ins, `rewardFor`, `advanceStreaks`, pauses and the ledger (spec 4, with the new Berries table); the feed; spending Berries; fair play (T4); and the clinician summary as a nice to have (T5).

**Also held here until handed out**

- T6: loading the real data into the deployed database (`qovery shell … -c node -c db/cli.ts -c seed`, which handles no secret), and spec 7's demo reset (deletes `source = 'app'` rows, the private store included, and puts the clock back).
- The demo clock, as `companion.md` section 8 ("How a step works") describes. Built: the clock row in Postgres, the real reset, the step buttons on `/desk`, and `at` and `source` on `invitation`. Still to do: `due(A, B)` in the clock route, once `moments()` is real.
- The companion as a delegate (`companion.md`, section 12): `act()` in `apps/web/src/server/move-together-act.ts` is real for `book`, `tell_friend` (a card in `invitation`), `release_spot` and the gentler swap (`swap()`, demo step 2), with `undo()` for a booking and a freed spot, on Postgres tests (checks 7, 10, 11). A yes to a booking card in `answers` goes through it, and `POST /api/bookings` writes its row through the same `book()`. `actions` and `actions/[actionId]/undo` read and write the private log. `say` books what she asks for through `act()` on the next session she means (`sessionMeant()`), and logs every refusal, the doctor line included (demo steps 6 and 7). Still a stub: `mandate`. `release_spot` frees only bookings the app made, so the demo reset never loses a seeded one. Backing off is in `move-together-backoff.ts`: `backOff()` (one unit test per row of the table) waits for `moments()` to call it, and `dropsToAsk()` already drops an action back to ask inside `act()`. Not built: a missed check-in dropping a standing booking (no standing bookings yet), and "stop" offering incognito. Next in the order of work: the mandate routes on `private_mandate`, then one standing booking (demo steps 4 and 5).
- Stretch goal, after the demo works: usage and effect metrics (`companion.md`, section 14), one aggregate route `GET /api/metrics` and an `event` table.
- The ai lane after Hlib stops at 16:00.
- The open points of `companion.md`, section 11: the clinician page's place, the voice lines, what the gateway keeps, who confirms the red-flag list, a pain score, spending Berries.

**Starts from**

- Stub routes: `bookings`, `check-ins`, `pauses`, `friendships`, `members/[id]/home`, `members/[id]/profile`, `members/[id]/sharing`, `members/[id]/feed`, `clinician/members/[id]`, `fairplay`. Each validates its body and returns its fixture. Replace the fixture with a function in `apps/web/src/server/`, as `notes.ts` does.
- New: `apps/web/src/server/move-together-game.ts` for the pure functions (`rewardFor`, `advanceStreaks`, `shouldNotify`, the feed's audience rules), with a unit test for each.
- `shouldNotify` (spec 3, check 4) decides whether a friend's booking becomes an `invitation`: none to a member in rest days or with an open pain flag or `ease_off`; none from a booker in incognito or with sharing off; at most one open card and one invitation a day; none for an activity answered "Not this week" that week. One unit test per rule. A booking is the only trigger, never a timer.
- Tables: `booking`, `check_in`, `pair_streak`, `pause` (no reason any more), `ledger_entry` (with a `kind`, and a negative amount for a spend), `invitation`, `fairplay_stat`.

**First check to make pass:** `companion.md` check 5 and section 6, as unit tests on `rewardFor`. Sophie's check-in with Marc pays 12 (10 × 1.2 with Marc; with friends it is 10 × the highest pair multiplier present, no extra 10, see `docs/decisions/2026-11-28-1212-berries-use-the-highest-friend-multiplier.md`), nothing beyond the dose, and an answer pays a flat 2 whatever it says. A pair at ×1.5 shows "next week ×1.6". Then a route test with the demo clock: a check-in counts only from 15 minutes before the start until the end.

**Depends on:** the data lane calls `rewardFor` and `advanceStreaks` on the history, so publish them first (proposed: 13:00). The companion books through your bookings logic.

**Watch**

- No route that a friend, the club or a clinician uses may reach the private store, directly or through a module: a test walks the imports.
- Incognito: friends see nothing of hers, and her sessions still earn the base Berries. Paused weeks cost nothing.
- Spending Berries has no route yet. It is an API shape: add it before 17:00 or not at all.
