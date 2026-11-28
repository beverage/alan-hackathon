# Plan: the Thryve data, signals and fair play (for the coding agent)

> **Partly replaced at 11:45 by `companion.md`,** which wins where they disagree: only the `slow_week` signal stays, personal data goes to the private store, the clinician summary is a nice to have, and `strain`, `drift`, `off_wrist`, the ranked clinician list and the back-test screen are dropped. Section 2 of `companion.md` says what happens to each work package.

Written from Alex's planning chat on Saturday 28 November, 10:30, after the kickoff. No code was written for this plan: it is yours to build. Read `AGENTS.md` first, then this file.

`packs/move-together/specs.md` is the export of revision 41. The team's document has moved on and you cannot read it, so this file carries what changed. Where the two disagree, this file wins. Everything marked *proposed* is not agreed by the team yet.

This file holds no row of the dataset and no user id. The people of the demo and their expected values are in `data/move-together/cast.md`, which git ignores.

## 1. What changed at the kickoff

- **Main track:** a product that helps people stay healthy. Three optional challenges:
  1. a health companion that remembers you, acts for you and speaks first at the right moment;
  2. make health prevention a game people want to play;
  3. spot a health problem with wearable data and help the person act on it.
- **We enter challenge 2 as primary** (Alex, 28 Nov; to confirm as a team). The same build covers challenge 3. Challenge 1 is a line in the pitch only: no chat companion.
- **We are judged heavily on how we use the wearable data.**
- **The story in one line:** the game spots a slow week early and sends a friend, before the streak breaks.
- **The demo beat:** on Tuesday night the slow-week signal fires for Sophie. On Wednesday 2 December 2026 Marc gets the nudge, invites her to the 12:30 Pilates at Collective République, they check in together, and their streak reaches its third week. The demo clock stays at 12:25.
- **Cut:** the landing page, the calendar, sessions created by members, the plan assistant.
- **Decided on Friday (Alex):** the hero's history follows the data; the timetable hours follow the data; every dimension the watch does not track is simulated, anchored to the member's own data where a hook exists, and marked as simulated.

## 2. Rules for the dataset

The terms: for the hackathon only, never passed on or published, deleted afterwards. The data is synthetic.

1. The dataset lives in `data/thryve/`. Today it is at `~/Downloads/hackathon_thryve_wearable_data_1k/` (2.4 GB unzipped). Ask Alex to move it, or read it from there through a path argument.
2. Nothing from it is committed, nothing goes into the image, nothing sits on a public page except the demo members' own screens.
3. **No user id, no row and no per-user number in a tracked file.** That covers code, tests, fixtures, the pack's documents and commit messages. The cast is configured from `data/move-together/cast.json` (you create it from `cast.md`). The guard refuses a capital U and four digits in any committed file, in the pre-commit hook and in CI. By hand: `git grep -nwE "U[0-9]{4}"` and `git ls-files data` both print nothing. Don't use `\b` with `git grep -E` on a Mac: it never matches, so the check passes whatever the file holds.
4. Totals and percentages over all users may be shown and committed.
5. Only what is needed is loaded: `users.csv`, the daily files, and the 15-minute files of the members we use. Never all 2.4 GB.
6. After the event, `data/thryve`, `data/move-together` and every table holding derived rows are deleted. Add a line for it to the README of the pack.

## 3. Inputs

| Input | Where | Notes |
| --- | --- | --- |
| Dataset | `data/thryve/` (see rule 1) | `users.csv`, `daily/<id>.csv`, `epoch/<id>.csv`, `README.md`, `LICENSE.txt`. Read its README once |
| Timetable | `~/Downloads/move_together_seed_v2_data_hours.json` | Ours and fictional, so it can be tracked: copy it to `packs/move-together/fixtures/timetable.json`. 18 activity types, 23 clubs, 47 weekly sessions. Hlib's original with the old hours is `move_together_seed.json` beside it |
| Cast | `data/move-together/cast.md` | Which users play Sophie, Marc and Léa, a second example for the clinician list, and the values your output must reproduce |
| Reference scripts | `data/move-together/reference/*.py`, on Alex's Mac only | The Python that produced every number in this file, run on the real data. Port the logic, do not commit the scripts. `early.py` (signals and back-test), `fair.py` (fair play), `bouts.py` (effort bouts), `timetable.py` and `hero2.py` (snapping to sessions, sessions together), `clin.py` (effort range per session) |

Dataset facts you will trip over:

- `users.csv` has quoted fields with commas inside (`profile_name`). Use a real CSV parser.
- Daily files: `day,data_type_id,data_type,value`, one row per day and type. 1000 steps, 2000 sleep minutes, 2100 and 2101 sleep start and end, 3001 resting heart rate (998 users), 3030 VO2max (309 users, skip it).
- Epoch files: `start,end,data_type_id,data_type,value`. 3000 is the mean heart rate per 15 minutes, 1000 steps per 15 minutes. Fitbit users (250) have sleep rows only, so no heart rate.
- Times are wall clock without a time zone, the same convention as ours. A missing measurement has no row.
- The year is 2025 and not every user covers it: the median is 295 days.

## 4. Definitions

Keep these exact: the checks in section 6 depend on them.

- **Usable pool:** users whose `epoch_data_types` contains 3000, with `first_day` on or before 2025-09-01 and `last_day` on or after 2025-12-07. Expect 261.
- **Date shift:** add 364 days to every date before it reaches a table. Wednesday 3 December 2025 becomes the demo Wednesday, 2 December 2026, and weekdays are kept. Rows after the demo clock are loaded too, so every route filters by `now()`.
- **Week:** Monday to Sunday.
- **Effort range:** `rest` is the median of the user's resting heart rate over the whole year. `max = 208 - 0.7 × age`, with the middle of the age band as the age (25, 35, 45, 55, 65). `low = rest + 0.4 × (max - rest)`, `high = rest + 0.6 × (max - rest)`. This is the 40 to 60% of heart-rate reserve from the HAS sheet.
- **Bout:** two or more heart-rate rows in a row, each at or above `low`, with starts exactly 15 minutes apart. Its start is the first row's start. Minutes in range are the rows at or below `high` times 15, minutes above are the rest.
- **Attended session:** a bout whose start is within 30 minutes of a session of the timetable on the same weekday, counting only activities whose `back_pain_status` is `suitable`. The nearest session wins. One attendance per member, date and session.
- **Together:** two members with an attendance on the same date and session.
- **Baseline:** the median of the previous 28 calendar days, the day itself excluded, with at least 14 values.
- **`slow_week`:** the mean of Monday and Tuesday steps (both days present) is under 70% of the member's usual, where usual is the mean of the same figure over the previous four weeks, with at least three of them present. It is known from Wednesday 00:00.
- **Low week** (what `slow_week` tries to predict): a week with at least six days of steps whose mean is under 70% of the mean of the previous four such weeks, at least three present.
- **`strain`:** resting heart rate at least 5 beats above its baseline for three calendar days in a row or more. Known from the third day.
- **`drift`:** the least-squares slope of resting heart rate over the year, times 365, is 3 or more, for users with at least 200 values.
- **`off_wrist`:** no daily row for three days or more inside the user's span.
- **Winning week:** a week with at least six days of steps whose mean is at least 90% of the mean of the previous four such weeks.

## 5. Work packages, in order

Suggested owner for all of it: Alex's lane, with Sundar on T4 and T5 (proposed). Each one is a branch in its own worktree and a pull request, as `AGENTS.md` says.

### T1. Derive (blocks everything else)

A command, `node packs/move-together/derive.ts <dataset dir> <timetable> <out file>`, that reads the dataset and writes `data/move-together/derived.json`. No dependency beyond Node. Put the pure functions (baseline, the four signals, bouts, snapping, the fair-play counts) where the tests run, for example `packages/core/src/wearable.ts` with `packages/core/test/wearable.test.ts`, and keep them idea-free. The command itself can stay in the pack.

Proposed shape of the output (adjust names to the tables, keep the content):

```
meta       { shiftDays: 364, demoDay: "2026-12-02", pool: <n>, source: "Thryve hackathon dataset, synthetic" }
fairplay   { clusters: [{ name, users, shareOfUsers, shareOfTop100, shareOfBottom100, winsGroupOfTen, winningWeekRate }],
             slowWeekMonTue: { weeks, lowRate, flagRate, caught, right },
             slowWeekMonWed: { weeks, lowRate, flagRate, caught, right },
             strain: { episodes, users }, drift: { rising, measured } }
members    [{ sourceId, gender, ageBand, device, cluster, usualSteps, restingHr, effortLow, effortHigh }]
days       [{ sourceId, day, steps, sleepMinutes, restingHr }]            window: 13 weeks before the demo day, plus the demo week
signals    [{ sourceId, kind, firstDay, lastDay, knownFrom, value, baseline }]
attended   [{ sourceId, date, sessionId, start, minutes, inRangeMinutes, aboveMinutes }]
together   [{ a, b, date, sessionId }]
```

- The member pool is the cast plus the first users of the usable pool by id, up to 100 (proposed).
- `fairplay` is computed over all 1,000 users from the daily files. The rest is for the pool only.
- The 15-minute files are read for the pool only, and only heart-rate rows from 2025-09-08 to 2025-12-07.
- "Wins a group of ten": draw 20,000 random groups of ten users with a fixed seed, and count which cluster holds the highest mean daily steps.

### T2. Tables and seed

- Add to the pack's `schema.sql` (safe to run twice): the member's wearable fields, `wearable_day`, `signal` (with `status` open, acted or dismissed, and the response taken), `fairplay_stat` (a key and a JSON value). Map `attended` and `together` onto the records the specs already name (`booking`, `checkIn`, `pairStreak`, `pause`, `ledgerEntry`) with a source of `history`.
- `packs/move-together/seed.ts` loads `data/move-together/derived.json` when it exists. When it does not (CI, a preview environment, a teammate without the dataset), it loads a small made-up fixture with the same shape and invented people. `/api/health` says which one is loaded.
- Streaks, pauses and Berries are **computed by the app's own functions** (`advanceStreaks`, `rewardFor`) from the history. Never typed in.
- The simulated dimensions follow section 7, and every simulated field is marked.
- Register the pack in `pack.config.ts`.

### T3. Signals for the member and the friend

- `GET /api/members/:id/signals`: the open signals known at `now()`.
- Home shows a card for the member (a slow start to the week, with a session a friend is going to) and one for the friend (an invitation to send, one tap).
- Responses, plain code (proposed): `slow_week` nudges the closest friend and offers a pause on Friday if nothing is booked. `strain` ranks gentler sessions first and asks the check-up question. `drift` shows on the clinician list only. `off_wrist` offers an "away" pause.
- `writeNudge`: the two short messages, through `reply` in `@base/core`, with a fixed fallback from `sentences()`. The model words the message, plain code decides that it is sent and to whom. No health word in what a friend reads.

### T4. Fair play

- `GET /api/fairplay` returns the `fairplay` block, and a page on the big screen shows it: who wins a steps leaderboard, how reachable a winning week is for each cluster, how early a slow week is caught.
- Numbers come from the database, not from this file.

### T5. Clinician summary

The review state of the clinician page becomes a one-screen summary: sessions counted against planned, pain today against last week, a week strip (sessions against the plan line, then pain, sleep, everyday steps, who she was with or "Paused"), up to five plain sentences of what stands out, her own words, and the days the watch was worn.

- `GET /api/clinician/members/:id` gains `weeks[]`, `standsOut[]`, `wearDays`, `shared[]`.
- "What stands out" comes from fixed rules over the week strip, not from the model (proposed): weeks above or below the plan, an empty week with everyday steps within 15% of usual, the week of shortest sleep, the share of sessions with a friend since the last pause, the share of session minutes inside or above the effort range.
- Never shown: heart-rate traces, bedtimes, sleep stages, anything from a friend's watch, any score. No alert comes from the watch: a signal prompts a question to the member, and only her answer can raise a flag.
- Nice to have: `GET /api/clinician/members`, the members ranked by open signals.

### T6. Getting the data into the deployed database

The image has no `data/`, so the container's own `setup` can only load the fixture. The real data is loaded from Alex's laptop.

- First choice: reach the deployed Postgres from the laptop (a port-forward with the Qovery CLI, or its address if it has one) and run the seed against it. To check with Alex.
- Fallback: a route that takes the derived file, protected by a token from the environment, called once from the laptop.
- Do it before 16:30, because a reload wipes the demo state.

## 6. Checks

Report each as passed, passed on simulation, or not run.

Over all users (small differences from rounding are fine; a different order of magnitude means a definition is off):

| What | Expected |
| --- | --- |
| Users, and by cluster | 1,000: 300 very active, 252 weekend couch, 248 weekend active, 200 night owl |
| Usable pool | 261 |
| Bouts in the pool, 2025-09-08 to 2025-12-03 | about 6,970 |
| Bouts that land on a session, new timetable | about 61% on any activity, about 42% on suitable ones (the old timetable: 32% and 23%) |
| `slow_week`, Monday and Tuesday | about 35,000 weeks; 9% low; 17% flagged; 62% of low weeks caught; 32% of flags right |
| The same with Wednesday added | 66% caught; 43% right; 14% flagged |
| `strain` | about 1,715 episodes across 663 users |
| `drift` | 149 rising of 786 measured |
| Top 100 by mean daily steps | 62% very active, 20% weekend active, 17% night owl, 1% weekend couch |
| Bottom 100 | 54% weekend couch, 31% night owl, 14% weekend active, 1% very active |
| Wins a random group of ten | about 61%, 20%, 16%, 4%, in the same order as the top 100 |
| Winning week rate | 71% very active, 63 to 64% for the other three |

For the cast: every line of "Expected" in `data/move-together/cast.md`.

For the repo:

1. The seed runs twice in a row without an error or a duplicate. *Proven by:* a database test.
2. With no `data/` folder the seed loads the fixture and `/api/health` says so. *Proven by:* a database test and a fresh clone.
3. `git grep -nwE "U[0-9]{4}"` and `git ls-files data` print nothing, and `npm run guard` passes. *Proven by:* the guard, in the pre-commit hook and in CI.
4. With `DEMO_NOW=2026-12-02T12:25:00`, Sophie has one open `slow_week` signal and Marc's Home shows the invitation. *Proven by:* a route test, then the phones.
5. A signal whose `knownFrom` is after `now()` is not returned. *Proven by:* a route test that moves the clock.
6. `npm run typecheck && npm test`.

## 7. The simulated dimensions

Rules proposed in the planning chat. Mark every field they produce as simulated.

| Dimension | Rule |
| --- | --- |
| Name | From a list, by gender. The cast keeps Sophie, Marc and Léa |
| Condition and plan | Members with a clinician page have chronic low back pain and an approved plan from the HAS list, two or three sessions a week. The others are friends without a plan |
| Weekly pain | A baseline of 5 to 7 at approval. Down 1 in a week with a counted session, up 1 in a week with none. Kept between 1 and 8 |
| Check-up words | A phrase from a fixed list, chosen by the direction of the pain score |
| Pause reason | From the paused week: "away" when the watch has a gap of three days or more, "pain" when everyday steps fall under 60% of usual, "busy week" when steps are usual, otherwise "no reason" |
| Friendships | Two to four friends per member, from the users who share the most sessions with them. The cast's friendships are fixed |
| Sharing | On for most members, off for a fixed share |

The pack's wording rules still hold: "recommended" and "the approved plan", friends never see a reason, and the made-up-data line on every public surface. On stage: people and their movement are Thryve's synthetic data, and friendships, clubs and pain scores are simulated.

## 8. What the data does not support

Say these plainly if a judge asks, and do not build against them.

- No pain, no condition, no workout label, no place and no link between two users is in the dataset.
- Friends almost never overlap by chance, so no long unbroken streak exists in the data. Weeks without a session together are paused, which is our rule anyway.
- Everyday steps of the weekend couch cluster mostly drift down over the autumn. The data shows no improvement, so we claim none.
- A member's sessions land on whichever club has a session at that hour, so a history hops between clubs.
- The signals detect change against a person's own baseline, never a condition. The thresholds are first passes and untuned.

## 9. Open, for Alex

1. Can the laptop reach the deployed database (T6)?
2. Pool size: 100 members, or fewer for speed?
3. Who takes T3 to T5, and does the team confirm challenge 2?
4. Which rule the demo uses: Monday and Tuesday (fits the 12:25 clock, noisier) or with Wednesday added.
5. If the specs are exported into the pack again, the hero's user ids and numbers have to be stripped first.

## 10. Review notes (Claude Code, 28 Nov, 10:30)

Checked against the dataset and the scripts: 1,000 users and the four cluster counts, the usable pool of 261, the whole cast inside it, the timetable (18 types, 23 clubs, 47 sessions, 9 suitable, `c08-s2` on Wednesday at 12:30), the 364-day shift keeping weekdays, and the cast's simulated figures (4 of 15, pain 6, 7, 8, 7, 6). Points to settle while building:

1. **Reset must not wipe the history.** The image has no `data/`, so a seed on the deployed app can only load the fixture. `POST /api/demo/reset` (and a start on an empty database) clears the demo day's state only (bookings, check-ins, nudges, check-ups after `now()`), never the loaded history (T2, T6).
2. **The API is public.** With no login, the member and clinician routes answer for any member at a public address. Keep the pool small, or return derived history only for the cast. Alex decides.
3. **"The previous four weeks" are rows, not calendar weeks, in the scripts.** `hero2.py` (Monday and Tuesday) keeps incomplete weeks as gaps inside the window. `early.py` (with Wednesday) drops them first, so its window reaches further back and its low week differs too. Open point 4 therefore compares two methods, not one extra day. Port the script of the rule the demo uses, exactly.
4. **Winning-week rate** in section 6 is the mean of each user's own rate, over users with 12 or more qualifying weeks (`fair.py`), not a rate pooled over weeks.
5. **`off_wrist`** has no reference script and no expected number. Say which daily type counts as worn (steps is the safe choice).
6. **Snapping ties** go to the first session in the timetable's order. Keep the JSON order.
7. **Sophie is close to the line:** her ratios for the weeks of 26 Oct, 2 Nov and 9 Nov are 0.76, 0.73 and 0.71. A small porting difference fires an earlier signal. The cast checks catch it.
8. **Marc's own `slow_week` fires (0.34).** With "nudge the closest friend", both of them get a nudge to invite the other. Proposed: one nudge per pair per week, to the friend of the member with the lower ratio.
9. **"Pool" means two things:** the usable pool (261) and the member pool (up to 100). The cast's pool counts (11 with effort in the demo window, about 36 with a signal) are over the 261.
10. **The landing page is cut,** but a check-in QR still needs to land somewhere for a phone without the app: the base's `/` page, with the made-up-data line.
