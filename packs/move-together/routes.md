# API route map

Every route under `apps/web/app/api`, as of 28 Nov at 14:00, after PR 51 (32 routes). Shapes are in `packages/shared/src/move-together.ts`, client methods in `packages/shared/src/client.ts`. Update this page when a route changes from stub to real.

**Status.** *Real*: reads and writes Postgres. *Part real*: some of it is real, the rest is still a fixture (the note says which). *Stub*: returns a fixture from `packs/move-together/fixtures/`. Every route checks its input and its output against its schema, stubs included. Real routes that keep a fixture for when there is no database say so.

**Private store.** Only the routes under `/api/members/[id]/`, `/api/demo/reset` and `/api/demo/clock` may reach `move-together-private.ts`; a test walks every other route's imports to check.

## The member's own routes: `/api/members/[id]/…`

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `GET home` | → `MemberHome` | Real: `home()`. Berries and friends' streaks from `profile()`, so Home and Profile agree; her plan and check-ins since Monday; invitations; 404 unknown member. The fixtures only without a database | game | `memberHome` → phone `home` |
| `POST invitations/[invitationId]/decline` | → `Invitation` | Real: "Not this week" on a card, and nobody is told; 404 for someone else's card | game | `declineInvitation` → phone `home` |
| `GET sessions?date=` | → `SessionList` | Filters by plan, care, calendar and memory before ranking | ai (the ranker) | `sessions` → phone `sessions`, `confirm` |
| `GET sessions/[sessionId]` | → `SessionDetail` | Real: `sessionDetail()`. One session at any point of its life: friends going, expected Berries, price and who will see it (the same `confirmation()` a booking returns), whether she booked, her check-in, who she showed up with and what it paid, up to `now()`. `blocked` is the fixed sentence when it has started, is outside her plan or her care level rules it out; 404 unknown member or session. No fixture | screens | `sessionDetail` → phone `session` |
| `GET profile` | → `Profile` | Real: every number computed; `profile.json` without a database | game | `profile` → phone `profile` |
| `PATCH sharing` | `UpdateSharing` → `Member` | Real: sharing, "Friends may nudge me" and incognito. A change of incognito is logged in `incognito_switch`, so `moments()` knows which cards came while it was on | game | `updateSharing` → phone `profile` |
| `GET moment` | → `CurrentMoment` | Real: `moments()` over her due moments in the private store (generated on clock steps, with a slow-start fixture fallback), at most one, none at night or in incognito, one unprompted a day. An answered card stops showing ("not now" comes back once after three hours), `backOff()` holds cards back after her answers, a card that came in incognito never counts as ignored, and memory keeps `friend_going` out for a friend below 0 or an hour at −0.5 or lower. Both friend references must still be visible. The projector receives no wearable check-in text. At `see_doctor` the card is suppressed. `moments.json` without a database | ai | `moment` → phone `companion`, `home`, web `/projector` |
| `POST answers` | `AnswerMoment` → `AnswerResult` | Real: the moment from the store, `careLevel()` with her last two days of feelings, never gentler than before. A yes books through `act()` (book, tell the friend), or swaps through `swap()`, or sets the standing booking when care permits. The Friday card can pause the week through the delegate. A card whose friend withdrew sharing cannot be acted on. Memory moves, and the answer is kept. After a second "not this one" on the same activity or hour, `raiseWhy()` writes the `two_declines` card, once | ai, game (`act()`) | `answerMoment` → phone `companion` |
| `POST say` | `SayToCompanion` → `SayResult` | Real: member-defined mental/social goals, explicit daily reports and private weekly progress, on-demand morning agenda with up to two preference-ranked options on an open day, explicit morning agenda opt-in/time and opt-out, approved weekly target, attendance, own bookings, eligible sessions, wearable summaries, explicit preferences, incognito guidance, explicit week pauses, and unambiguous bookings through the delegate. Private walking previews compare next week’s hypothetical minutes with the usual routine and check recorded calendar conflicts. Profile can request the same preview or dated fictional lab history. The chat retains member-scoped history and displayed session choices. It can compare listed prices and other reads, and resolve an explicit ordinal booking after rechecking eligibility. A question never grants booking consent. Claude can read the selected profile, upcoming bookings, friends’ shared upcoming bookings, recent check-ins, goal progress and eligible booking options. An expression of interest returns matching activity slots. Confirming one books through the delegate. The server authorizes actions. An explicit request can invite a friend or reschedule a booking to a named time or the next eligible slot. | ai, game (`act()`) | `say` → phone `companion` |
| `GET actions` | → `ActionLog` | Real: her private log up to `now()`, newest first | game | `actions` → phone `actions`, web `/projector` |
| `POST actions/[actionId]/undo` | → `ActionLog` | Real: `undo()`; 404 unknown line, 409 a message or past the window | game | `undoAction` → phone `actions` |
| `GET mandate` | → `Mandate` | Real: her mandate in the private store | game | `mandate` → phone `mandate` |
| `PATCH mandate` | `UpdateMandate` → `Mandate` | Real: `canSet()` first (403 for what can't be raised, 400 for a standing booking that isn't `book` at auto, 404 for an unknown pattern), then kept, so `act()` sees it | game | `updateMandate` → phone `mandate` |
| `GET memory` | → `MemoryList` | Real: `recall()` at `now()`, newest first | ai | `memory` → phone `memory` |
| `PATCH memory/[lineId]` | `UpdateMemoryLine` → `MemoryList` | Real: her words replace the fixed sentence, the weight doesn't move | ai | `updateMemoryLine` → phone `memory` |
| `DELETE memory/[lineId]` | → `MemoryList` | Real: `forget()`; the weight reads as 0, and older check-ins don't bring it back | ai | `deleteMemoryLine` → phone `memory` |
| `GET feed` | → `Feed` (activity posts can include `actorName`, `activityId` and `clubName` for illustrated cards, and `sessionId` when the post is about a dated session, which the phone opens) | Real: `feed()` from bookings, check-ins, pauses (and the Monday each ends), the ledger, invitations, her companion lines and sessions a club added (`session_pattern.added_at`, everyone counts as near), newcomers (`member.joined_at`, her friends only), only what she may see, up to `now()`, newest first; `feed.json` without a database | game | `feed` → phone `feed` |
| `GET pause-reason?week=` | → `WeekPause` | Real: whether she paused the week holding `week` (default today), and her reason | game | `weekPause` → phone `profile` |
| `POST choice` | `PickChoice` → `PickedChoice` | Real: which of an open card's choices her spoken or typed words mean. One model call (`readChoice`), checked in plain code: an id that was offered, or null. Changes nothing | ai | `pickChoice` → phone `companion` |
| `POST pause-reason` | `SetPauseReason` → `PauseReasonSet` | Real: her reason for a week she paused, or null for "No reason", in `private_pause_reason`; 404 when that week isn't paused | game | `setPauseReason` → phone `profile` |

## Social and club routes

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `POST /api/bookings` | `CreateBooking` → `BookingCreated` | Real: the row is written by `book()`, the same function `act()` uses. Friends going and the Berries quote are computed, and friends get an invitation card (201 new, 200 already booked, 404 unknown, 409 started). Spots aren't counted yet | game | `createBooking` → phone `confirm` |
| `POST /api/check-ins` | `CreateCheckIn` → `CheckInResult` | Real: open from 15 minutes before until the end, for a session she booked; one ledger entry each (201 new, 200 already in, 404, 409). `method: "friend"` with a friend's own code checks both in to the session they both booked that is open now (400 own code, 404 no one has it, 409 none open) | game | `checkIn` → phone `check-in`, `scan` |
| `POST /api/pauses` | `CreatePause` → `Pause` | Real: `pauseWeek()`, once (201 new, 200 already, 404, 409 for a week that's over). The reason is `pause-reason` | game | `createPause` → phone `profile` |
| `POST /api/friendships` | `CreateFriendship` → `Friendship` | Real: by id or by her friend's code; 400 her own code, 404 unknown | game | `createFriendship` → phone `profile`, `scan` |
| `GET /api/projector/current` | → `ProjectorCurrent` | Real: the session open for check-in at `now()` (else the next one booked that day), who is in (sharing, not incognito), and once two friends are in, "together" with the pair's streak week and the group's Berries. `code` and `link` are null: no sticker (decision 2026-11-28-1435). Fixture without a database | screens | `projector` → web `/projector` |
| `GET /api/fairplay` | → `FairPlay` | Stub | game | `fairPlay` → web `/fairplay` |
| `GET /api/metrics` | → `Impact` | Stub: `fixtures/impact.json`. Totals and rates only, no member id. `impact-baseline.ts` writes the baseline weeks from the raw files; placeholders until it has run | Alex | `impact` → web `/impact` |

## Clinician routes

Nice to have since the pivot (`companion.md`, section 11, open question 1).

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `GET /api/clinician/members/[id]` | → `ClinicianView` | Reads member and plan from the database. Sophie has a simulated summary. Other members have empty summaries | game (ai for the review state) | `clinicianView` → web `/clinician/[id]` |
| `PATCH /api/plans/[id]` | `UpdatePlan` → `Plan` | Persists edits to a draft or plan under review | ai | `updatePlan` → nobody yet |
| `POST /api/plans/[id]/approve` | `ApprovePlan` → `Plan` | Records the clinician and first approval time | ai | `approvePlan` → web `/clinician/[id]` |

## Demo routes

| Method and path | In → out | Status | Owner | Client method → caller |
| --- | --- | --- | --- | --- |
| `GET /api/demo/clock` | → `DemoClock` | Real: kept in Postgres, in memory without a database | game | `demoClock` → phone `scan`, `profile` |
| `POST /api/demo/clock` | `SetDemoClock` → `DemoClock` | Real. Its step from A to B makes the standing bookings (`dueStanding`) and companion cards from real bookings, attendance, feedback, upcoming sessions, weekly attendance and Friday pair activity, then words each card once, computes streaks and publishes the new clock | game | `setDemoClock` → web `/desk`, `/projector` |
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
| `POST /api/voice/session` | Member ID → single-use token and expiry | Opens a Gradium live transcription WebSocket for incremental captions | Phone companion |
| `POST /api/voice` | Reply text and signed ticket → WAV audio | Gradium synthesis for the live companion | Phone companion |

## What needs the database

Every real route. The ones that keep a fixture for a bare server (`home`, `profile`, `sharing`, `moment`, `feed`, the demo clock and reset) say so above; the rest fail without `DATABASE_URL`, and the stubs keep working.

## Gaps worth knowing

- The clinician summary panels use simulated data. The plan itself persists.
- `updatePlan` has no caller: the clinician's dose edit, whose review state the pivot removed.
- `backOff()` and `memoryAllows()` are built and tested, but no route calls them yet.
- `GET /api/metrics` serves the impact page from a fixture; the measures from the tables are still the stretch goal in `companion.md`, section 14.
- Spending Berries has no route (`companion.md`, section 11, open question 6).
- After 17:00, no route may change its shape.
