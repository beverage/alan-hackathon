# The companion and the game

Decided by the team on Saturday 28 November at 11:40, confirmed by Alex at 11:45. Where this file disagrees with `thryve-plan.md`, `specs.md` or the README's list, this file wins. Everything marked *proposed* is not agreed yet. This file holds no user id.

## Where it stands

- [x] Mo recalls completed member chat turns and active preferences, resolves displayed session choices, and answers listed-price questions alongside other reads (`mo-chat-route.test.ts` and `mo-chat-live.test.ts`).

- [x] Members can preview next week’s walks from chat or Profile, check recorded clashes and view fictional demo labs (`move-together-speech.test.ts`).

The checks below include the merged wording, model-input privacy and backoff changes (#79, #74, #56). Phone acceptance is tracked separately.

**Checks of section 10**

- [x] 1. `moments()` gives one moment at most, none at night or in incognito (`move-together-companion.test.ts`). Her moments come from the private store and stop once answered (#52).
- [x] 2. The clock writes the cards from attendance, feedback, bookings and approvals. The PostgreSQL demo walk checks their order, resets, then walks the same steps again (`move-together-demo-walk.test.ts`).
- [x] 3. A red flag gives the doctor line and no proposal (`move-together.test.ts`, `move-together-act.test.ts` step 7)
- [x] 4. No friend, club or clinician route reaches the private store (`move-together.test.ts`)
- [x] 5. Beyond the dose, or an answer reporting pain, changes no Berries but the flat 2 (`move-together-game.test.ts`, `move-together-memory.test.ts`)
- [x] 6. Nothing a friend receives holds a reason or a health word (`move-together.test.ts`, `feed.test.ts`, `invitations.test.ts`)
- [x] 7. `ask` never runs without her yes, and `never` never runs (`move-together-act.test.ts`, `move-together.test.ts`)
- [x] 8. `PATCH mandate` can't raise `spend_berries`, `share_with_clinician` or `contact_doctor` (`move-together.test.ts`)
- [x] 9. Outside the plan or beyond the dose is refused and logged (`move-together-act.test.ts`). Step 6 on the phone isn't run yet.
- [x] 10. Undo restores the state before it (`move-together-act.test.ts`)
- [x] 11. The agent's booking and a manual one write the same row (`move-together-act.test.ts`)
- [x] 12. Declines and ignored proposals reduce nudges, two declines raise a single question, and an explicit “stop” offers incognito controls (`move-together-companion.test.ts`, `move-together-speech.test.ts`).
- [x] 13. The clock survives restart, resets, and processes overlapping requests for the same time once (`demo-clock.test.ts`).

**Order of work of section 12**

- [x] (1) `act()` with `book` and `tell_friend` behind the card's answers (#20)
- [x] (2) The log page with undo for `book` (#21, phone `actions`)
- [x] (3) `release_spot` and `swap_gentler` after an "afterwards" answer at ease off (#22)
- [x] (4) Backing off for one decline and for two ignored proposals: the plain code (#30), called by `moments()` before each card (#56)
- [x] (5) The refusals: outside the plan, and the doctor line (#33)
- [x] (6) The mandate with one standing booking, and its page (#43, phone `mandate`)
- Nice to have:
  - [x] Editing memory lines (#38)
  - [x] Mo consults Claude on ordinary chat turns. Claude chooses read tools and composes a response using their results. The local service checks booking consent and permissions. A request for swimming returns eligible swim times, and an explicit selection can be booked and read back from the member’s account (`mo-chat-route.test.ts`, `mo-chat-live.test.ts`).
  - [x] Members can request a week pause in their own words or from a Friday card. Both paths check their mandate.
  - [x] `move_booking` moves one named booking to a requested time or the next eligible slot, optionally with a sharing friend who has booked. Undo restores the original spot when available (`move-together-speech.test.ts`).
  - [x] “Invite Léa to my Pilates today at 12:30” invites one opted-in friend to an existing booking. Her friend chooses whether to join.
  - [ ] `spend_berries` awaits a game redemption flow (section 11).

**Order of work of section 13**

- [x] (1) The busy blocks are in the seed, and `act()` refuses a clash (#31). The sessions route drops clashes before ranking (#55; `move-together-sessions.test.ts`).
- [x] (2) `remember` runs on a yes, a decline and a check-in (#38). The sessions route calls `recall()` and `memoryAllows()` before ranking (#55), and asks the model once per list, not at every poll (#68); `move-together-sessions.test.ts`.
- [x] (3) `GET memory` from the store, and delete (#38)
- [x] (4) The "bad time" and "not for me" answers move the weights (`move-together-memory.test.ts`). The weights only reach proposals with (2).
- [x] (5) Mo answers wearable questions from stored snapshots (#51) and offers a suitable session when the slow-week signal arrives (#84). A sustained change in steps, sleep or resting heart rate can prompt a private check-in. The member can answer or skip. The pack README describes how to rehearse it with made-up readings.

**Checks of section 13**

- [x] 1. A clash is never booked (`move-together-busy.test.ts`) nor listed (`move-together-sessions.test.ts`, #55).
- [x] 2. "Bad time" keeps that hour out of her sessions list, that day and later that week (`move-together-model-inputs.test.ts`)
- [x] 3. Each row of the remembering table moves only its weights (`move-together-memory.test.ts`)
- [x] 4. No friend name, answer line or id reaches the model: `rankSessions` and `wordMoment` with a recording provider, and the sessions path against Postgres (`move-together-model-inputs.test.ts`). What friends read in the list is a fixed sentence (#68)
- [x] 5. A deleted line stays deleted and reads as 0 (`move-together-memory.test.ts`)
- [x] 6. `clashes()` and `isFree()` are tested, and the import test covers `private_busy` (`move-together-busy.test.ts`, `move-together.test.ts`)

Members can ask “Help me move more”, “Help me unwind”, or “Help me connect with someone” for an optional next step. Asking for guidance creates no booking, invitation or goal.

**The other sections**

- [x] Section 3: the incognito switch on Profile, honoured by bookings, the feed, invitations and `moments()`
- [ ] Section 6: a session alone or together, the dose cap and the flat 2 for answering are built (#16, #28). Still to build: the plan completed, a new club, welcome back, a newcomer, and spending.
- [x] Section 7: the feed (#48, #50)
- [x] Section 7: a feed post about a session opens that session's page: before booking, booked, after the check-in (`session-detail.test.ts`). Built after the 15:30 lock on Alex's call; the phone page is checked on the simulator, not on the three phones.
- [ ] Section 8. The PostgreSQL demo walk covers all eight steps, including reset and replay. Real-phone acceptance is pending.
- [x] Section 9: the toy, a light pass (#45). No voice line plays yet (open question 2).
- [ ] Section 14: the page `/impact` and `GET /api/metrics` are in, on a fixture (`impact.test.ts`). Grey lines are the pool's weeks without the app, blue lines are worked out from them by `simulate()` under the assumptions the page states, which are set from the event study (`impact.md`, section 5), and the tiles and the funnel are a simulated cohort. Still to do: run `packs/move-together/impact-baseline.ts` on the raw files, since the baseline weeks are placeholders until then and the page says so; the five headline measures from the tables; the private store's aggregate; the event log.


Members can choose one private mental goal and one private social goal. “Set my mental goal to take a quiet break 3 days a week” sets an action in the member’s own words. “I completed my mental goal today” counts one day; “Show my wellbeing goals” reads the current week’s reports. Changing the action starts fresh. “Remove my mental goal” deletes its reports. Friends, clinicians and the projector do not receive these goals.

In conversation, Mo can look up the member’s next booked class, explain a named activity against the current eligible sessions, and respond to a request for exercise, a break or company. A short-lived private topic keeps a follow-up such as “Another idea?” or “And tomorrow?” on topic. It contains only a category and, for a session search, a catalogue activity ID. Clarifying a possible voice transcription only looks up times. Booking still requires an explicit matching command.

A member can ask “Good morning” for today’s upcoming bookings and weekly progress. If the day is free and the approved goal has room, it offers up to two available sessions ranked by her activity and time preferences. She can ask “What’s my goal?” for the approved target and actual attendance. “Turn on my morning agenda at 08:30” enables a private daily card at the chosen morning time (08:00–11:59, default 09:00). “Turn off my morning agenda” or the card’s **Turn off morning agendas** button stops it. The server clock step delivers at most one agenda per day. Existing cards, the daily nudge budget, incognito, pauses, care and quiet hours take priority. `morning-agenda.test.ts` exercises the member routes against Postgres.

If she has set a mental or social goal, the morning agenda can offer a small step for a quiet break or reaching out to someone. For a custom goal it offers to open the member’s own description. Mo alternates between eligible goals, leaves out a goal after its weekly target, and stops suggesting steps for the day once she records one. The member can ignore the suggestion or record completing it herself. Only her own screen renders this line. Editing or removing a goal updates an open agenda.

## 1. What changed

- **Challenges 1 and 2.** Challenge 1 is a companion that remembers you, acts for you and speaks first at the right moment. Challenge 2 is the game. Challenge 3 (the wearable data as a challenge) is dropped, and nothing is sent to a practitioner automatically.
- **Why:** privacy came up in two conversations with Alan's team, about a health insurer holding activity data and about gamification.
- **What challenge 1 looks for:** it remembers, acts and speaks first. It is very clear about when to send someone to a doctor and when not. A working demo, with flair.
- **The companion is proactive,** no longer a weekly check-up. It looks like a small toy inside the social app. The demo steps the clock through several days.
- **We go deep on "acts"** (Alex, 11:50): the organisers' slide says depth on one dimension beats a tour of all three. The companion is a delegate with a mandate (section 12). Remembering and speaking first stay as small as section 4 describes, and serve the acting.

## 2. What happens to the Thryve plan

| Part of `thryve-plan.md` | Now |
| --- | --- |
| T1 derive | Kept, smaller (*proposed*): the cast, about 20 members for the feed, the fair play totals |
| T2 tables and seed | Kept, into the private store where the data is personal |
| T3 signals | `slow_week` only, and the member hears first (section 3) |
| T4 fair play | Kept: totals over all users |
| T5 clinician summary | Nice to have, as a summary the member chooses to send |
| T6 loading the deployed database | Kept |
| `strain`, `drift`, `off_wrist`, the ranked clinician list, the back-test screen | Dropped |
| The weekly check-up, `readCheckup`, flags to the clinician | Dropped: the companion's moments and `readFeedback` replace them |

## 3. The privacy boundary

- **Personal data:** wearable days, the companion's moments and memory, feeling scores, her answers. It lives in the private store: the `private_*` tables, read and written only by `apps/web/src/server/move-together-private.ts`.
- **Server data:** what is social by nature: friendships, bookings, check-ins, streaks, Berries. No health word.
- **The model** receives one moment at a time, with no name and no id. `wordMoment` writes with blanks (`{friend}`) that plain code fills.
- **Proven by:** `test/move-together.test.ts` walks the imports of every route that is not the member's own (`/api/members/[id]/...`) and of every web page, and checks that none reaches the private module.
- In today's prototype the private store is a separate area on the server, since the data is made up. Do not add a native storage module without Alex. The app has no login, so "her own routes" means the routes under her id, not real access control. **Never write "everything stays on the device":** the model runs in the cloud through the gateway.
- **The member hears first.** The slow-start moment goes to the member. A friend hears only when she taps to join, or when she has switched on "Friends may nudge me". Nothing a friend reads carries a health word or a reason.
- **Incognito:** one switch on Profile. While it is on, nothing of hers is visible to friends, the companion sends nothing unprompted, and her sessions still earn the base Berries.

## 4. The moment engine

Plain code decides that there is a moment and which one. The model words it (`wordMoment`) and ranks the options (`rankSessions`). `moments(member, now)` returns at most one moment, so stepping the demo clock is what makes the companion speak. No background job.

| Moment | Trigger, in plain code | What the companion does |
| --- | --- | --- |
| `slow_start` | Monday and Tuesday steps under 70% of her usual (the `slow_week` signal) | Proposes a session a friend is going to, and books it on a yes |
| `friend_going` | A friend with sharing on booked a session inside her plan, at an hour that suits her habits | Asks whether to join |
| `tomorrow` | She has a booking the next day | Asks if it is still on, and how she feels from 1 to 10, with one tap |
| `afterwards` | Thirty minutes after a session ends | Asks how it went, by voice or one tap |
| `two_declines` | The same activity or hour declined twice | Asks why once, with three choices: not for me, bad time, not feeling well |
| `dose_reached` | The weekly dose is done | Says that rest counts, and proposes nothing more that week |
| `week_at_risk` | Friday, with no session together yet | Offers one last session together, or a pause |
| `welcome_back` | A friend returns after a paused week | Suggests a session together |

- **Budget:** one unprompted message a day, none at night, none in incognito. A booking offer expires at session start, including any “not now” repeat. A swap expires when either session starts. A paused week holds shared offers and automatic standing bookings while existing bookings remain available.
- **Memory:** accepting, declining, attending and not showing up move simple weights per activity, hour and friend. Her answers are kept as she gave them. One screen lists what the companion remembers, and she can edit and delete each line.
- **`readFeedback`** (through `extract`) turns her answer into: liked or not, pain up or down, tired, time conflict. Plain code checks the result and acts on it. Her words are used, never her tone of voice.

## 5. The doctor boundary

Plain code and fixed sentences from `sentences()`, never the model: `careLevel()` and the lists in `apps/web/src/server/move-together-words.ts`. The red-flag phrases are checked first, so the model can neither raise nor lower a red flag; its reading can only make the next list gentler. A clinician has to confirm the lists and the wording before they are called anything but a draft.

| Level | When | What happens |
| --- | --- | --- |
| `carry_on` | Nothing below applies | The companion proposes as usual |
| `ease_off` | A feeling score of 4 or lower two days in a row, pain up, or words such as stiff, sore or exhausted | Gentler sessions first, no invitations sent, a pause offered |
| `see_doctor` | Numbness in a leg or the groin, a leg getting weaker, trouble passing urine, fever with back pain, pain after a fall | A fixed sentence, no activity proposed, the ways to reach a doctor, and 15 or 112 for an emergency |

The companion never names a condition, never interprets a symptom, never mentions medication and never changes the plan. A card in the app says so in the same words.

## 6. The Berries economy, first draft

Berries reward showing up, never volume or intensity. Nothing is ever lost. An answer earns the same whatever it says. All of it is plain code.

| Earned for | Berries | Limit |
| --- | --- | --- |
| A session attended alone, inside the plan | 10 | Up to the weekly dose, nothing beyond it |
| The same session with friends | 10 times the highest pair multiplier among her friends present, instead of the 10 above | 1.0 in the first week together, plus 0.1 a week, up to 2.0. Up to the dose too |
| The week's plan completed | 10 | Once a week |
| Answering the companion after a session | 2 | Once per session, the same for any answer |
| A first session at a new club | 5 | Once per club, once a week |
| Welcome back: the first session together after a paused week | 10 each | Once per pause |
| Bringing a newcomer who checks in | 15 each | Once a month |

Never earns: sessions beyond the dose, minutes above the effort range, a low pain score, sending invitations, an activity outside the plan. Never loses: no decay, paused weeks cost nothing.

| Spent on | Berries |
| --- | --- |
| A guest pass for a friend | 80 |
| A session fee at a paid club | 100 for the affordable tier, 200 for the middle tier |
| A donation | Any amount |
| Something for the mascot | 20 to 60 |

No shop, no partner offers, and no placement a club can buy: the ranker uses the plan, availability and friends only.

## 7. The feed

| Event | Who sees it |
| --- | --- |
| A friend booked or checked in to a session | Friends, when the friend's sharing is on |
| You checked in together, and the streak grew | The pair |
| A streak is paused, or resumed | The pair, never with a reason |
| An invitation, a guest pass used, a newcomer joined | The people involved |
| The companion speaks first, asks afterwards, suggests something gentler, or says the dose is reached | The member only |
| Berries earned, the week's plan completed, a donation | The member only |
| A club adds a session time or a beginner session | Everyone near that club |

## 8. The demo, stepped with the clock

The stubs already give these cards and log lines in this order (`fixtures/moments.json`, `fixtures/actions.json`). `move-together-demo-walk.test.ts` walks steps 1 to 8 through the real routes, stepped with the clock route, then resets and walks them again: the two walks must read the same. Step 1's "third week" comes from `fixtures/history.json`: Sophie and Marc at their Wednesday Pilates on 18 and 25 November, made up with the data's shape (the streak with Marc is simulated in `cast.md`). `saveStreaks()` works the streak out from those check-ins (two weeks, ×1.2), at the reset, at each clock step and when the server starts; the demo check-in pays 10 × 1.2. Léa's weeks with Sophie are not in it yet.

| Step | Clock | What happens |
| --- | --- | --- |
| 1 | Wed 2 Dec, 12:25 | The toy has a dot. Slow start: Marc is going to Pilates at 12:30. Sophie says yes. The log shows two lines: booked, told Marc. They check in together and the streak reaches its third week |
| 2 | Wed, 13:45, then 13:50 | "How did it go?" She loved it and her back is a bit stiff: the level moves to ease off. The companion offers to free Thursday's swim with Marc and book Friday's 17:00 Pilates with Léa instead. She says yes. The log shows: freed Thursday, told Marc she can't make it, booked Friday, told Léa |
| 3 | Thu 3 Dec, 09:00 | A proposal (Léa's Saturday walk) she ignores. Nothing else happens |
| 4 | Tue 8 Dec, 09:00 | After three yeses with Marc, the companion asks for a standing booking. She agrees, and "What I may do for you" shows it |
| 5 | Tue 8 Dec, 12:30 | 24 hours before the next Wednesday Pilates: it is booked, logged as a standing booking, with an undo until 10:30 on Wednesday |
| 6 | Any time | She asks for the interval run. Refused: outside her plan. The log shows the refusal and its reason |
| 7 | Any time | She says her leg has gone numb. The fixed doctor line, no proposal, and the log shows that nothing was booked |
| 8 | Any time | She opens what the companion remembers, then switches incognito on |

Step 2 uses Thursday's swim and Friday's Pilates, not a Nordic walk and tai chi: those are not in Sophie's approved plan, so plain code would refuse them. Steps 3 to 5 need made-up history after the demo Wednesday, marked as simulated, and the sessions of the week of 7 December in the seed. Step 1 follows the data, as `data/move-together/cast.md` describes.

### How a step works

There is no background job: moving the clock is the whole simulation. The phones and the screens poll every 2 seconds, so a step shows within 2 seconds. Time changes three kinds of thing:

| Kind | Examples | How it happens |
| --- | --- | --- |
| Worked out on read | A session goes from upcoming to open for check-in (15 minutes before) to over; past sessions leave the list; a week becomes paused; a signal's `known_from`; wearable days | A filter on `now()` in the query. Nothing runs |
| Scripted | Marc's booking for the 12:30 Pilates, Léa back on Friday, the simulated Saturday walk | Seeded rows with `source = 'history'` and a time in the future (`created_at`, `at`, `known_from`). Every read filters on `<= now()`, so a row appears when the clock reaches it |
| Written by the companion | A moment and its wording (`wordMoment`), a booking made on a yes, an invitation | Never on read: a model call can take 8 seconds, and polls come every 2. When `POST /api/demo/clock` moves the clock from A to B, it runs `due(A, B)`: for each demo member, `moments(member, B)` in plain code, then the model's wording, stored with `source = 'app'`. Unique keys make a second run write nothing. Polls read the stored rows |

- **The clock is one row in Postgres,** so a redeploy or a restart mid-rehearsal keeps it. Every step writes the row, and the server reads it back when it starts (`apps/web/instrumentation.ts`). With no row, `now()` falls back to `DEMO_NOW`. The route's shape stays `{ now }`. One container only, since the clock is held in memory between steps.
- **The clock can go back.** Every row carries the clock time it was written at, and reads filter on it, so going back hides it again. `POST /api/demo/reset` is for a clean run: it deletes the `source = 'app'` rows, the private store included, and removes the clock row. Scripted rows stay and hide on their own.
- **`invitation` needs `at` and `source` columns,** like the other tables, so it can be scripted, put in order, hidden until its time and cleared by the reset.
- **`/desk` holds the controls:** one button per step of the table above, "+15 min", and Reset. A step waits for the wording, at most 8 seconds with the fallback, members in parallel.
- **No clock that runs on its own at speed:** a step repeats exactly, a running clock doesn't.
- **The demo's bookings are scripted** in `fixtures/demo-bookings.json`: Marc at Wednesday's 12:30 Pilates and Thursday's swim, Léa at Friday's 17:00 Pilates and her Saturday walk, Marc at the next Wednesday's Pilates, Léa at Friday 18 December's 17:00 Pilates for the week after her pause, which raises the welcome-back card (history rows). Sophie's own Thursday swim is an app row, because the swap frees it and `unbook()` frees app rows only. The demo reset puts it back, and turns her incognito and sharing back to the seed's.
- A clock step creates the after-session, gentler swap, weekly completion, friend, standing, welcome-back, tomorrow, and Friday week-at-risk cards from database events. Replaying a step preserves the first card for each event. Slow start comes from each member’s latest assigned snapshot and a suitable shared session, at most once a week. Sophie’s seeded opener preserves the snapshot-free rehearsal. For the standing-offer rehearsal, `fixtures/history.json` supplies two invented past yeses. A skipped session has no after-session card.

## 9. The toy

A small creature in a corner of the app, with a dot when it has something to say. A tap opens the card and plays the voice line. It never pops up on its own. It is our own creature, not Alan's mascot. The phone already has `expo-audio` and `expo-speech-recognition`, so a voice line from a URL and hold-to-talk need no new native module.

## 10. Checks

1. `moments(member, now)` returns one moment at most, and none in incognito or at night. *Proven by:* unit tests with a moved clock.
2. Stepping the clock through the steps above gives the cards in order. *Proven by:* a route test (passes on the stubs now), then the phones.
3. A red-flag sentence gives the fixed doctor line and no proposal, with the model stubbed to say otherwise. *Proven by:* a unit test (passes now, on `careLevel` and the stub answer route).
4. Friend, club and clinician routes cannot read the private store. *Proven by:* the import test (passes now).
5. A session beyond the dose, or an answer reporting pain, changes no Berries total other than the flat 2 for answering. *Proven by:* unit tests on `rewardFor`.
6. Nothing a friend receives contains a reason or a health word. *Proven by:* a test over every friend-facing template, the feed fixture and the `tell_friend` lines (passes now; extend it as templates are added).
7. An action whose mandate is `ask` is never done without her yes, and `never` is never done. *Proven by:* unit tests on `decide()` (pass now).
8. `spend_berries`, `share_with_clinician` and `contact_doctor` cannot be raised by `PATCH /mandate`. *Proven by:* a route test (passes now).
9. A request outside the plan or beyond the dose is refused and logged with its reason. *Proven by:* unit tests and a route test on `say` (pass now), then step 6 on the phone.
10. Every action has a log line, and undo restores the state before it. *Proven by:* a route test that books, undoes and compares (the stub checks only the undo window today).
11. The agent's booking and a manual booking produce the same rows. *Proven by:* a test that runs both.
12. Each row of the backing-off table, and a standing booking made at 24 hours before and dropped back to ask after a missed check-in. *Proven by:* unit tests with a moved clock (the standing booking passes now: `apps/web/test/move-together-standing.test.ts`, through the answers route and the demo clock's step).
13. The clock survives a restart, and a reset removes every `source = 'app'` row, keeps the history and puts the clock back at `DEMO_NOW`. *Proven by:* `apps/web/test/demo-clock.test.ts` against Postgres (passes now). Still to prove once `due()` and the reads exist: stepping to the same time twice writes nothing new, and a scripted row stays hidden until its time.

## 11. Open

1. Is the clinician page out of the must-haves?
2. Which voice lines play, and through which voice service? Nothing calls one yet: `/api/audio` only measures a recording.
3. Is anything sent through the gateway kept or used for training? To ask Qovery or AWS on site.
4. Who confirms the red-flag list and the doctor wording? No clinician has seen them.
5. "Pain up by 2" needs a pain score, and no moment asks for one. Today `ease_off` uses the model's reading ("pain up") instead.
6. Spending Berries has no route yet. It is an API shape, so it must land before 17:00 or wait.
7. Does voice go through `/api/audio` to text and then `readIntent`, or are the buttons and the text box enough for today?
8. May the companion free a spot on its own when she reports a red flag, or only stop proposing? Today it only stops.
9. Resolved: ordinary free speech uses the read-only tool loop described in section 13.
10. Who agrees the memory weights in section 13 before they are built?
11. What lifts "talk to a doctor"? Today it holds once she has said it (`latestCare`), whatever she answers after. Ease off lasts 48 hours from the answer that brought it.

## 12. The companion as a delegate

For each kind of action she says "just do it and tell me" (`auto`), "ask me first" (`ask`) or "never". Plain code checks the mandate before every action, and the model can only propose. The same names everywhere: `DelegateAction` in the shapes, the mandate, the log.

| Action | What it does | Starts at | Can be raised to "just do it"? |
| --- | --- | --- | --- |
| `propose` | Shows a session, through the moment engine | Always on | n/a |
| `book` | Books the proposed session | Ask first | Yes, as a standing booking: one session pattern, optionally with one friend |
| `tell_friend` | Tells the friend she is joining them, or can't make it | Follows `book` | Never sent in incognito or with sharing off |
| `invite_friend` | Asks a friend along to a session she booked | Ask first | No |
| `move_booking` | Moves a booking to the next slot that fits | Ask first | Yes |
| `release_spot` | Frees her spot, and tells the friend she can't make it | Ask first | No |
| `swap_gentler` | Replaces a booking with a gentler session after pain or tiredness | Ask first | No |
| `pause_week` | Pauses the week with a friend, so nothing is lost | Ask first | Yes |
| `spend_berries` | A guest pass, a session fee, a donation | Ask first | **No, always asked** |
| `share_with_clinician` | Passes her own words to the clinician | Ask first | **No, asked every single time** |
| `contact_doctor` | Nothing: the companion only shows the fixed doctor line | Never | **Cannot be changed** |

**One path for every action.** `act(member, action, params, origin)`, where origin is `proposal` (she answered a card), `said` (her voice or text) or `standing`. It calls `decide()` in `apps/web/src/server/move-together-delegate.ts`, which checks, in order: the plan (activity suitable in her approved plan, dose not exceeded); the doctor boundary ("ease off" allows gentler sessions only, "talk to a doctor" allows nothing); incognito and sharing; then the mandate. Then `act()` does it **through the same server functions the manual routes use**, with no second code path for the agent, and writes one row of the log with the time until which it can be undone (two hours before the session). Every message to another person is a fixed sentence from `say` with no reason in it.

**Backing off,** in plain code over the answers to proposals:

| What she does | What the companion does |
| --- | --- |
| One "not this one" | No question. That option's weight drops, and nothing new before the next day |
| "Not now" | The same proposal may come back once, not before three hours |
| Two declines of the same activity or hour | Asks why once: not for me, bad time, not feeling well |
| "Not feeling well", or a feeling score of 4 or lower | Ease off: gentler only, offers to free the spots of the next 48 hours, then quiet for two days |
| Ignores two proposals in a row | Silent for seven days. The toy stays, with no dot |
| Booked and did not check in | No reproach. A standing booking drops back to ask first |
| Undoes two automatic actions of the same kind | That action drops back to ask first |
| Says stop | Incognito is offered |

**How autonomy grows.** After three yeses to the same session pattern with the same friend, the companion asks once (`standing_offer`). A yes sets `book` to auto for that pattern. A standing booking is made when the clock reaches 24 hours before the session, and logged with an undo until two hours before it. She reads and changes every level on one page, "What I may do for you".

**Routes,** all under her own id so the private-store test covers them: `GET moment`, `POST answers` (returns what was done, asked or refused), `POST say`, `GET actions` ("What I did for you"), `POST actions/[actionId]/undo`, `GET` and `PATCH mandate`, and the memory routes. The private tables: `private_moment` (with `action`, `replaces_session_id` and `status`), `private_mandate`, `private_action`, `private_memory`.

**Where the model is used:** `readIntent` (new, through `extract`) reads what she said into yes, no, later, a reason or a request, and the request goes through `act()` like any other; `careLevel()` runs on her words first and does not depend on it. `wordMoment` words a proposal. `rankSessions` orders candidates already filtered by the plan, the level and her memory weights. The model never decides whether an action is allowed, and never writes what another person reads: `writeNudge`'s friend line is now always the fixed sentence.

**Order of work.** Must have, in this order: (1) `act()` with `book` and `tell_friend` behind the card's answers (step 1); (2) the log page with undo for `book`; (3) `release_spot` and `swap_gentler` after an "afterwards" answer at ease off (step 2); (4) backing off for one decline and for two ignored proposals (step 3); (5) the refusals: outside the plan, and the doctor line (steps 6 and 7); (6) the mandate with one standing booking, and its page (steps 4 and 5). Nice to have: `readIntent` for free speech beyond the buttons, `move_booking` with a slot both friends can make, `pause_week` by the companion, editing memory lines, `invite_friend`, `spend_berries`.


## 13. Tools and memory

From the team's conversation at 12:30: the companion needs the calendar, the health data, booking, and a memory it adds to and reads from. Everything marked *proposed* is not agreed yet.

For ordinary member chat, Claude receives the member’s full typed message or voice transcript, including any names or health details the member says. Claude chooses the read tools it needs. The server executes the requested reads for the current member and returns privacy-filtered results for Claude to use in its reply. Private details are filled locally. Changes still require the relevant consent, mandate and care checks.

| Tool | What it gives | Today | Still to do | Owner |
| --- | --- | --- | --- | --- |
| **Calendar** | Whether she is free at a time | `private_busy`, seeded with made-up blocks for Sophie, Marc and Léa over the demo week and the week of 7 December, leaving every demo session free. `clashes()` and `isFree()` in the private module. `act()` refuses to book a session that clashes (`busy`, with a fixed sentence) | `moments()` checks it once it proposes on its own. The sessions route drops clashes before ranking (`move-together-sessions.ts`). Nothing is read from a real calendar (decided on 27 Nov) | data |
| **Health** | Her steps, sleep and resting heart rate (last 7 days against her usual), and the `slow_week` signal | `private_wearable_source` and `private_wearable_context`, filled by `import-context.ts` (decision 2026-11-28-1331; the old `private_profile`, `private_wearable_day` and `private_signal` are not seeded). `POST say` answers her questions from them in fixed sentences (`wearableAnswer()`) | The scripted `slow_start` card shows only when her snapshot says `detected` and `known_from_demo` has come; with no snapshot by that day it stands as scripted. With a snapshot, `slowStartPick()` picks what it proposes: a session later that day a friend who shares has booked, in her plan, free and allowed by her memory; none, no card. No effort range in the snapshot. **No HealthKit today:** it needs a native module, so Alex and three phones, and no phone change after 17:00 | data |
| **Booking** | Book, free a spot, swap for something gentler, tell the friend | Real: `book()` and `unbook()` in `move-together-bookings.ts`, shared with `POST /api/bookings`; `act()` and `swap()` in `move-together-act.ts`, with the log and undo. A yes on a card already goes through it | `POST say` through `act()` (still a stub after `careLevel()` and `decide()`); `move_booking`, `pause_week` and standing bookings (section 12, order of work) | Alex's lane |
| **Remember** | Writes what she showed and told the companion | Real: `remember()` and `rememberWords()` in the private module, one row per event, once per moment or action. The answers route calls them for every answer, and `undo()` after an undone booking. The steps are plain code in `move-together-memory.ts` | Seeded history for the data lane, so step 8 has older lines too | ai |
| **Recall** | What the companion knows about her, at `now()` | Real: `recall()` adds the rows and her check-ins up to `now()` (`fold()`), `GET memory`, and `PATCH` and `DELETE memory/[lineId]`. `memoryAllows()` is the filter before ranking | `moments()` calls them once it proposes on its own. The sessions route already filters with `memoryAllows()` and puts liked friends first | ai |

**How remembering works** (built in `move-together-memory.ts`, plain code, the numbers to tune at a sync):

| What happens | What moves |
| --- | --- |
| A yes to a proposal | The activity, the hour and the friend each +0.2 |
| "Not this one" | The activity −0.2 |
| Two declines, and she answers "bad time" | That hour −0.5, with the line "14:30 on a weekday is a bad time" |
| Two declines, and she answers "not for me" | That activity −0.5 |
| After a session, "loved it" | That activity +0.2 |
| After a session, "not for me" | That activity −0.5 |
| Two declines, and she answers "not feeling well" | Nothing in memory: ease off instead (section 12, backing off) |
| She checked in | The activity +0.1, the friend +0.1 |
| Booked and did not check in | Nothing in memory: no reproach. A standing booking drops back to ask (section 12) |
| She undoes an action | The activity and hour of that session −0.2 |
| An answer after a session | Kept word for word as a line of kind `answer`, weight 0 |

Weights stay between −1 and 1. Each line carries `at`, so stepping the clock back hides it again (section 8, "How a step works"), and the demo reset deletes the `source = 'app'` lines.

**How recalling works** (*proposed*):

- **Before ranking:** an hour or activity at −0.5 or lower is not proposed, and a session that clashes with her calendar is dropped. The rest goes to `rankSessions` in the fixed order, with friends she likes going with first. The ranker never sees the weights.
- **In `moments()`:** `friend_going` only for a friend at 0 or above and an hour above −0.5.
- **To the model:** `wordMoment` may get one activity line ("You like Pilates"). Never a friend line, never an answer line, never a name.
- **On the memory screen:** every line, newest first. She can delete any line: her rows for it are deleted, its weight goes back to 0, and an older check-in doesn't bring it back. Editing puts her words in place of the fixed sentence, and the weight doesn't move.

**Checks.**

1. A session that clashes with a busy block is never proposed or booked by the companion. *Proven by:* a unit test on the sessions filter with a seeded busy block.
2. After she answers "bad time" for an hour, no proposal at that hour comes back that week. *Proven by:* a unit test with a moved clock.
3. Each row of the remembering table moves the weights it names, and only those. *Proven by:* unit tests on `remember`.
4. What reaches the model holds no friend name, no answer line and no id. *Proven by:* a test on the `wordMoment` and `rankSessions` inputs, with the stub provider recording what it got.
5. A deleted line stays deleted, and its weight reads as 0. *Proven by:* a route test: delete, then `GET memory` and the sessions filter.
6. A friend's busy blocks reach her routes as free or busy only, never with their label, and no friend, club or clinician route reads `private_busy`. *Proven by:* a unit test on `isFree`, and the import test as for the rest of the private store.

**Order of work.** (1) The busy blocks in the seed and the filter, since the ranker needs them; (2) `remember` on yes, decline and check-in, and `recall` before ranking; (3) `GET memory` from the store, and delete; (4) the "bad time" and "not for me" answers; (5) the Thryve days and `slow_week` from the store. Nice to have: memory lines she edits, a tool loop for free speech, writing bookings to her real calendar.

## 14. Stretch goal: measuring the effect

Alex's lane, after the demo works. The question for the pitch: does taking part change how much members move, and how they feel? The headline measures and the list stay those of `specs.md`, "Engagement signals to collect"; this section says how to build them on what exists now, and what the pivot changed.

**The rules stay.** Health-linked numbers only in aggregate. Friends, clubs and the club screen never receive any of it. In production it needs the member's consent and a legal basis.

**Where the numbers come from:**

| Measure | From |
| --- | --- |
| The five headline measures (weekly active, dose met, together rate, booked to attended, completion at 12 weeks) | `booking`, `check_in`, `pair_streak`, `pause`, `plan`, as the specs say. "Weekly active" now counts a check-in or an answer to the companion, since the check-up is gone |
| What the companion did, and how members took it | The private log: actions done, asked and refused (by reason), undone; proposals accepted, declined, "not now" and ignored; backing off triggered; standing bookings made and dropped |
| Movement, the closest thing to a health effect | `private_wearable_day` against bookings and check-ins: steps in weeks with a session together against weeks without, and against the member's own baseline before she joined. Totals only, as `fairplay` already does for the dataset |
| How members feel | The 1 to 10 feeling scores and the care levels from `careLevel()`, in aggregate; how often the doctor line is shown |
| What is stored nowhere yet | A shortlist shown with each session's rank, an invitation shown, a button used: one append-only `event` table (member, kind, subject, time) and a one-line `track` call where they happen |

**Changed by the pivot:** the specs' "Check-ups and safety" rows now read the companion's answers, the care levels and the doctor line; "flags" and their review are gone.

**Shape.** One route, `GET /api/metrics`, outside `/api/members/[id]`, returning totals and rates only, never a member id. It may not import the private module (the private-store test checks), so the private store gets one sanctioned way out: an aggregate function in `move-together-private.ts` that returns counts over all members and nothing per member, with a test that its output holds no id. A page for the pitch can read the route; nothing a friend or a club sees may.

**The data caveat.** The demo's history is made up and marked simulated, so any effect it shows is illustrative. What the dataset does and does not support, and the published evidence, are in `impact.md`. Say so on the page, beside the line "A hackathon prototype with made-up data. Not a product, not medical advice."
