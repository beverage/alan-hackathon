# Her wearable data lives in the snapshot tables from PR 44; the old wearable tables are not seeded

`private_wearable_source` and `private_wearable_context`, filled by `packs/move-together/import-context.ts`, are the only store for her steps, sleep, resting heart rate and the slow week, and the `slow_start` moment reads `slow_week` from her latest snapshot (status `detected`, `known_from_demo` reached by `now()`) instead of `private_signal`. `private_profile`, `private_wearable_day` and `private_signal` stay in the schema but nobody seeds or reads them (T2's wearable days and T3's seeded signal are dropped), so the `Signal` shape and `fixtures/signals.json` are unused.

Alex, 28 Nov 2026, 13:31.
