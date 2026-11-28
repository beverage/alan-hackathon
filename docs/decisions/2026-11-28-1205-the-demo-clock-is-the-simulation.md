# The demo clock is the whole simulation: no background jobs, and model calls or writes happen only when the clock steps

What depends on time is worked out from `now()` on read, other people's actions are seeded rows that appear when the clock reaches them, and anything that writes or calls the model runs once inside `POST /api/demo/clock`; the clock lives in Postgres and goes backward only through the demo reset. `packs/move-together/companion.md` section 8 has the details.

Alex, 28 Nov 2026, 12:05.
