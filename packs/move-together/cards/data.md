# Lane card: data (proposed: Alex)

**Owns:** `thryve-plan.md` T1 (smaller: the cast, about 20 members for the feed, the fair play totals), T2 (tables and seed, with personal data in the private store), T3 (`slow_week` only, into `private_signal`), T4's totals, T6 (the real data into the deployed database), the made-up history for the days after Wednesday, and spec 7 (seed, demo clock, reset). `companion.md` section 2 says what changed.

**Starts from**

- `packs/move-together/seed.ts`: people, friendships, the timetable as dated sessions for the demo week, and Sophie's plan. History goes where it says `T2`.
- `packs/move-together/schema.sql`: server data (no prefix) and the private store (`private_profile`, `private_wearable_day`, `private_signal`, `private_moment`, `private_answer`, `private_memory`). Every history row carries `source = 'history'`. The file runs at every server start, so keep each statement safe to run twice.
- `apps/web/app/api/members/[id]/signals/route.ts` and `apps/web/app/api/demo/reset/route.ts` (stubs). Both may import `move-together-private.ts`; nothing else outside `/api/members/[id]` may.
- `apps/web/app/api/demo/clock/route.ts` is real already: `GET` reads `now()`, `POST {"now": "…"}` moves it, `{"now": null}` goes back to `DEMO_NOW` (set on the deployed service to `2026-12-02T12:25:00`).

**First check to make pass:** with the clock at `2026-12-02T12:25:00`, Sophie has one open `slow_week` signal in the private store, and her moment route gives the slow start with Marc's 12:30 Pilates. *Proven by:* a route test, then the phones. Before that, the totals over all users match section 6 of `thryve-plan.md`.

**Depends on:** nobody to start. The game lane's `rewardFor` and `advanceStreaks` turn the history into streaks and Berries (proposed: 13:00).

**Watch**

- No dataset id, row or per-user number in a tracked file. The app's ids map to dataset users only in `data/move-together/cast.json`.
- A demo reset deletes rows with `source = 'app'`, in the private store too, and puts the clock back. It never deletes the history.
- The history after Wednesday is made up and marked simulated; the demo needs a Saturday session so that Sunday reaches the dose of 3 (`companion.md`, section 8).
