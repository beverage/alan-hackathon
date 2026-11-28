# No route for her signals; usage and effect metrics become a stretch goal

`GET /api/members/[id]/signals` and `memberSignals` are removed: no screen showed them, and `moments()` reads the `slow_week` signal from the private store to raise the `slow_start` card. The `Signal` shape, `private_signal` and `fixtures/signals.json` stay. Collecting usage and health-effect metrics is a stretch goal with its own aggregate route, `GET /api/metrics`, described in `packs/move-together/companion.md`, section 14.

Alex, 28 Nov 2026, 13:00.
