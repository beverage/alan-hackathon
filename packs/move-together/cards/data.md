# Lane card: data (proposed: Alex)

**Owns:** `thryve-plan.md` T1 (derive), T2 (tables and seed), T3's signals (the route, and which card Home shows), T6 (the real data into the deployed database), and spec 7 (seed, demo clock, reset).

**Starts from**

- `packs/move-together/seed.ts`: people, friendships, the timetable as dated sessions for the demo week, and Sophie's plan. History goes where it says `T2`.
- `packs/move-together/schema.sql`: `wearable_day`, `signal` and `fairplay_stat` exist, and the member's wearable fields. Every history row carries `source = 'history'`.
- `apps/web/app/api/members/[id]/signals/route.ts` and `apps/web/app/api/demo/reset/route.ts` (stubs).
- `apps/web/app/api/demo/clock/route.ts` is real already: `GET` reads `now()`, `POST {"now": "…"}` moves it, `{"now": null}` puts it back.
- New: `packs/move-together/derive.ts`, and the pure functions in `packages/core/src/wearable.ts` with `packages/core/test/wearable.test.ts` (idea-free).

**First check to make pass:** section 6 of `thryve-plan.md`, check 4. With `DEMO_NOW=2026-12-02T12:25:00`, Sophie has one open `slow_week` signal, and Marc's Home shows the invitation. *Proven by:* a route test, then the phones. Before that, the totals over all users match section 6.

**Depends on:** nobody to start. The game lane's `rewardFor` and `advanceStreaks` turn the history into streaks, pauses and Berries, so agree a time for them (proposed: 13:00). Until T2 lands, every lane reads the fixtures.

**Watch**

- No dataset id, row or per-user number in a tracked file. The app's ids (`sophie`, `marc`, `lea`, `claire`) map to dataset users only in `data/move-together/cast.json`.
- A demo reset deletes rows with `source = 'app'` and puts the clock back. It never deletes the history (review note 1).
- Section 10 of `thryve-plan.md` lists the review's ten points. Points 3 to 6 change numbers.
- The timetable keeps its names without accents ("Republique"). Spec 7 wants accents: change `timetable.json` and the fixtures together, or leave both.
