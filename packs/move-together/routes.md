# API route map

Every route under `apps/web/app/api`, as of 28 Nov, after PR 33 (30 routes). Shapes are in `packages/shared/src/move-together.ts`, client methods in `packages/shared/src/client.ts`. Update this page when a route changes from stub to real.

**Status.** *Real*: reads and writes Postgres. *Part real*: some of it is real, the rest is still a fixture (the note says which). *Stub*: returns a fixture from `packs/move-together/fixtures/`. Every route checks its input and its output against its schema, stubs included.

**Private store.** Only the routes under `/api/members/[id]/` and `/api/demo/reset` may reach `move-together-private.ts`; a test walks every other route's imports to check.

## The member's own routes: `/api/members/[id]/…`

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `GET home` | → `MemberHome` | Stub | game | `memberHome` → phone `home` |
| `GET sessions?date=` | → `SessionList` | Stub | ai (the ranker) | `sessions` → phone `sessions`, `confirm` |
| `GET profile` | → `Profile` | Stub | game | `profile` → phone `profile` |
| `PATCH sharing` | `UpdateSharing` → `Member` | Stub | game | `updateSharing` → phone `profile` |
| `GET moment` | → `CurrentMoment` | Stub: the latest moment of `moments.json` at `now()` | ai | `moment` → phone `companion`, `home` |
| `POST answers` | `AnswerMoment` → `AnswerResult` | Part real: `careLevel()`; a yes to a booking goes through `act()` (book, tell the friend), a yes to the gentler swap through `swap()`. The moment is still the fixture, and the answer isn't stored | ai, game (`act()`) | `answerMoment` → phone `companion` |
| `POST say` | `SayToCompanion` → `SayResult` | Real: `careLevel()`, then the next session she means through `act()`; every refusal is logged. The activity is matched by its words, not `readIntent` | ai, game (`act()`) | `say` → phone `companion` |
| `GET actions` | → `ActionLog` | Real: her private log up to `now()`, newest first | game | `actions` → phone `actions` |
| `POST actions/[actionId]/undo` | → `ActionLog` | Real: `undo()`; 404 unknown line, 409 a message or past the window | game | `undoAction` → phone `actions` |
| `GET mandate` | → `Mandate` | Stub | game | `mandate` → phone `mandate` |
| `PATCH mandate` | `UpdateMandate` → `Mandate` | Stub, but `canSet()` is real: 403 for what can't be raised, 400 for a standing booking that isn't `book` at auto. Nothing is kept, so `act()` doesn't see it | game | `updateMandate` → phone `mandate` |
| `GET memory` | → `MemoryList` | Stub | ai | `memory` → phone `memory` |
| `PATCH memory/[lineId]` | `UpdateMemoryLine` → `MemoryList` | Stub | ai | `updateMemoryLine` → phone `memory` |
| `DELETE memory/[lineId]` | → `MemoryList` | Stub | ai | `deleteMemoryLine` → phone `memory` |
| `GET feed` | → `Feed` | Real: `feed()` from bookings, check-ins, pauses (and the Monday each ends), the ledger, invitations and her companion lines, only what she may see, up to `now()`, newest first; `feed.json` without a database | game | `feed` → phone `feed` |
| `GET pause-reason?week=` | → `WeekPause` | Real: whether she paused the week holding `week` (default today) and her reason | game | `weekPause` → phone `profile` |
| `POST pause-reason` | `SetPauseReason` → `PauseReasonSet` | Real: her reason for a week she paused, or null for "No reason", in `private_pause_reason`; 404 when that week isn't paused | game | `setPauseReason` → phone `profile` |

## Social and club routes

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `POST /api/bookings` | `CreateBooking` → `BookingCreated` | Part real: the row is written by `book()`, the same function `act()` uses (201 new, 200 already booked, 404 unknown member or session). Friends going, the Berries quote and the price are the fixture's | game | `createBooking` → phone `confirm` |
| `POST /api/check-ins` | `CreateCheckIn` → `CheckInResult` | Stub | game | `checkIn` → phone `check-in` |
| `POST /api/pauses` | `CreatePause` → `Pause` | Real: `pauseWeek()`; 201 new, 200 already paused, 404, 409 a week already over. No reason: that is `pause-reason` | game | `createPause` → phone `profile` |
| `POST /api/friendships` | `CreateFriendship` → `Friendship` | Stub | game | `createFriendship` → nobody yet |
| `GET /api/projector/current` | → `ProjectorCurrent` | Stub | screens | `projector` → web `/projector` |
| `GET /api/fairplay` | → `FairPlay` | Stub | game | `fairPlay` → web `/fairplay` |

## Clinician routes

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `GET /api/clinician/members/[id]` | → `ClinicianView` | Stub; must never reach the private store | game (ai for the review state) | `clinicianView` → web `/clinician/[id]` |
| `PATCH /api/plans/[id]` | `UpdatePlan` → `Plan` | Stub | ai | `updatePlan` → nobody yet |
| `POST /api/plans/[id]/approve` | `ApprovePlan` → `Plan` | Stub | ai | `approvePlan` → web `/clinician/[id]` |

## Demo routes

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `GET /api/demo/clock` | → `DemoClock` | Real: kept in Postgres, in memory without a database | game | `demoClock` → phone `scan` |
| `POST /api/demo/clock` | `SetDemoClock` → `DemoClock` | Real. `due(A, B)`, the companion's writes for a step, waits for `moments()` | game | `setDemoClock` → web `/desk` |
| `POST /api/demo/reset` | → `DemoClock` | Real: deletes every `source = 'app'` row, the private store included, keeps the history, puts the clock back | game | `resetDemo` → web `/projector` |

## Base routes (any pack)

| Method and path | In → out | Status | Client method → caller |
| --- | --- | --- | --- |
| `GET /api/health` | → `Health` | Real: the commit, the clock, the model in use, whether Postgres answers | `health` → phone `settings` |
| `GET /api/health/model` | → result of one model call | Real; costs a few tokens, never polled | none (the bootstrap) |
| `GET /api/users` | → `User[]` | Real | `users` → phone `index` (the picker) |
| `GET /api/notes`, `POST /api/notes` | `CreateNote` → `Note` | Real: the working slice to copy | `notes` → phone `notes` |
| `GET /api/notes/latest` | → `Note` or null | Real | `latestNote` → web `/screen` |
| `POST /api/audio` | form data → `AudioUploaded` | Real: measures the recording, keeps nothing | `uploadAudio` → phone `record` |

## What needs the database

The real routes and `POST answers` (for a yes), `POST say` (for a named activity or a red flag) and `POST /api/bookings`. Without `DATABASE_URL` they fail; the stubs keep working.

## Gaps worth knowing

- Three client methods have no caller yet: `createPause` (the manual twin of `pause_week`), `createFriendship` (adding a friend in person, not in the demo) and `updatePlan` (the clinician's dose edit, whose review state the pivot removed).
- There is no metrics route yet: see the stretch goal in `companion.md`, section 14.
- `PATCH mandate` keeps nothing, so a change on "What I may do for you" doesn't reach `act()` yet.
- `moments()` doesn't exist: `GET moment` and the demo clock's `due()` wait for it, and so does `backOff()`.
- After 17:00, no route may change its shape.
