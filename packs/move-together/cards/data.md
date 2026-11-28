# Lane card: data, the dataset and the history (Sundar)

**Owns:** `thryve-plan.md` T1 (smaller: the cast, about 20 members for the feed, the fair play totals), T2 (tables and seed, with personal data in the private store), T3 (`slow_week` only, into `private_signal`), T4's totals into `fairplay_stat`, and the history the companion decides from: past proposals, answers and memory weights, plus the made-up days after Wednesday. `companion.md` section 2 says what changed. Loading the deployed database (T6), the demo reset and the clock are in Alex's lane (`game.md`).

**Starts from**

- `packs/move-together/seed.ts`: people, friendships, the timetable as dated sessions for the demo week, and Sophie's plan. History goes where it says `T2`.
- `packs/move-together/schema.sql`: server data (no prefix) and the private store (`private_profile`, `private_wearable_day`, `private_signal`, `private_moment`, `private_answer`, `private_memory`). Every history row carries `source = 'history'`. The file runs at every server start, so keep each statement safe to run twice.
- Her `slow_week` signal goes in `private_signal` (the shape is `Signal`, the example `fixtures/signals.json`), read and written only through `move-together-private.ts`. No route serves it: `moments()` reads it to raise the `slow_start` card (decision `2026-11-28-1300`).
- The demo clock is real: `POST /api/demo/clock {"now": "…"}` moves it, and the deployed service starts at `2026-12-02T12:25:00`.

**First check to make pass:** with the clock at `2026-12-02T12:25:00`, Sophie has one open `slow_week` signal in the private store, and her moment route gives the slow start with Marc's 12:30 Pilates. *Proven by:* a route test, then the phones. Before that, the totals over all users match section 6 of `thryve-plan.md`.

**Depends on:** nobody to start. `rewardFor` and `advanceStreaks` (Alex's lane) turn the history into streaks and Berries (proposed: 13:00); until then, seed the bookings and check-ins and leave the totals to them. Streaks are built: seed the pairs' history as `check_in` rows (`source = 'history'`), never `pair_streak` values, which `saveStreaks()` recomputes from check-ins on every demo reset and clock move.

**Watch**

- No dataset id, row or per-user number in a tracked file. The app's ids map to dataset users only in `data/move-together/cast.json`.
- A demo reset deletes rows with `source = 'app'`, in the private store too. It never deletes the history, so every row you seed carries `source = 'history'`.
- The history after Wednesday is made up and marked simulated. The demo (`companion.md`, section 8) needs: Sophie booked on Thursday's 14:30 swim with Marc (step 2 frees it; the companion frees only bookings with source `app`, so book it at the start of the demo rather than as history, or step 2 has nothing to free); three earlier yeses to Wednesday Pilates with Marc (step 4); and the session instances of the week of 7 December, which `seed.ts` doesn't create yet (`demoWeek` holds one week).
