# The demo script (draft)

Three weeks of Sophie's life, from Monday 30 November to Sunday 20 December 2026, played on stage in about four minutes by moving the demo clock. *Draft, Saturday 28 November: the team still has to agree it.* Where this disagrees with `companion.md` section 8, this file is the proposal that would replace it.

Everything about people is made up or simulated. Sophie's week up to the demo Wednesday follows the wearable data (`data/move-together/cast.md`, never copied here); everything after the demo clock is simulated and marked so.

## Who does what on stage

| Person | Plays | Holds |
| --- | --- | --- |
| Presenter 1 | Narrator | The laptop: `/projector` on the big screen, the right arrow moves the clock |
| Presenter 2 | Sophie | The iOS Simulator, beside `/projector` on the big screen, so the room sees her companion |
| Presenter 3 | Marc | A real phone |
| Presenter 4 | Léa | A real phone |

The big screen shows the landing-page QR, one lane each for Sophie, Marc and Léa, and the clock. Every beat below lands in those lanes, so the room can follow what happens on the phones without seeing them.

## The beats

The clock column is what "Next step" moves to. *Live* means a presenter does it on a phone at that moment; *scripted* means a seeded row appears when the clock reaches it.

### Week 1: a slow start (30 November to 6 December)

| # | Clock | What happens | Who acts | Shows |
| --- | --- | --- | --- | --- |
| 1 | Wed 2 Dec 12:25 | Her Monday and Tuesday were well under her usual, from her own watch data. The toy has a dot: "A slow start to the week. Marc is going to Pilates at 12:30. Want to go together?" She taps yes. The companion books it and tells Marc | Sophie, live | Wearable signal, the moment engine, the toy, `book` and `tell_friend` through `act()`, her calendar left 12:30 free |
| 2 | Wed 12:30 | Sophie and Marc check in together. The screen chimes: "Sophie and Marc showed up together · week 3", Berries at Marc's multiplier | Sophie and Marc, live | Check-in, pair streaks, Berries (10 × the highest friend multiplier) |
| 3 | Wed 13:45 | "How did it go?" She holds to talk: loved it, back a bit stiff. Ease off: the companion offers to free Thursday's swim with Marc and book Friday's 17:00 Pilates with Léa instead. Yes: Thursday freed, Marc told she can't make it, Friday booked, Léa told. It skipped the 14:00 yoga because of her team meeting | Sophie, live | Voice, `readFeedback`, `careLevel()` at ease off, `release_spot`, `swap_gentler`, the calendar filter |
| 4 | Fri 4 Dec 17:00 | Sophie and Léa check in together. Her weekly dose is done: "Rest counts this week", and nothing more is proposed | Sophie and Léa, live | A second pair streak, `dose_reached`, Berries capped at the dose |

### Week 2: it becomes a habit (7 to 13 December)

| # | Clock | What happens | Who acts | Shows |
| --- | --- | --- | --- | --- |
| 5 | Mon 7 Dec 09:00 | Léa is away this week and pauses it from her Profile. Sophie's lane shows the streak with Léa paused, with no reason. Léa gets no invitations this week | Léa, live | Pauses, privacy (friends never see why) |
| 6 | Tue 8 Dec 09:00 | Third yes to Wednesday Pilates with Marc: "Shall I book this one every week?" Yes. "What I may do for you" now shows it as "just do it" | Sophie, live | The mandate, autonomy that grows |
| 7 | Tue 8 Dec 12:30 | 24 hours before: Wednesday's Pilates is booked on its own and Marc is told. The log says "standing booking", with an undo until Wednesday 10:30 | Scripted (the clock) | Standing bookings, the log, undo |
| 8 | Wed 9 Dec 12:30 | Sophie and Marc check in: week 4, the multiplier goes up | Sophie and Marc, live | Streak growth |

### Week 3: boundaries (14 to 20 December)

| # | Clock | What happens | Who acts | Shows |
| --- | --- | --- | --- | --- |
| 9 | Mon 14 Dec 09:00 | Léa is back: the streak is on again. She books Friday's Pilates, and Sophie gets one card: "Léa is going to Pilates on Friday at 17:00. Join her if you're up for it", with Join and Not this week | Léa, live | `welcome_back`, the streak resumed, invitations (`shouldNotify`) |
| 10 | Mon 14 Dec 09:05 | Sophie: "Book me the interval run." Refused: it's outside her plan. The log shows the refusal and why | Sophie, live | Plan limits in plain code, refusals logged |
| 11 | Mon 14 Dec 09:10 | Sophie: "My leg has gone numb." The fixed doctor line, 15 or 112, no proposal, and the log shows nothing was booked | Sophie, live | The doctor boundary: fixed sentences, never the model |
| 12 | Mon 14 Dec 09:15 | She opens what the companion remembers, deletes a line, then turns incognito on. The toy goes quiet | Sophie, live | Memory she controls, incognito |

The close: back to the QR, "Keep moving, together."

## Coverage

| Feature | Beat |
| --- | --- |
| Wearable signal (`slow_week`) | 1 |
| Companion moments: slow start, afterwards, dose reached, standing offer, welcome back | 1, 3, 4, 6, 9 |
| The delegate: `book`, `tell_friend`, `release_spot`, `swap_gentler`; the log; undo | 1, 3, 7 |
| The mandate and standing bookings | 6, 7 |
| Calendar busy blocks | 1, 3 |
| Check-ins, pair streaks, Berries | 2, 4, 8 |
| Pauses and a streak resumed | 5, 9 |
| Invitations | 9 |
| Refusals and the doctor boundary | 10, 11 |
| Memory, incognito, the toy, voice | 1, 3, 12 |

Not in the stepped script: adding a friend by QR or code, sharing off, Profile, the feed, fair play (`/fairplay`), the landing page. Candidates for the opening or the close, or for questions afterwards.

## What the script needs before it runs

Checked against `main` on 28 November at 14:00, after #51, #54 and #57.

**Done**

- **The wearable signal behind beat 1.** Sundar's importer (`import-context.ts`) and the snapshot tables are merged, and the slow-start card shows only when her snapshot says `slow_week` (#57). The companion also answers questions about her wearable data through `say` (#51). That gives an optional extra line at beat 1: "How did I sleep?"
- **Mandate changes are kept** (beat 6). `PATCH mandate` now writes to the private store.
- **Standing bookings happen on their own** (beat 7). When the clock moves, `POST /api/demo/clock` makes them (`dueStanding`) and works the streaks out again.
- **Pauses and invitations** (beats 5 and 9) use real routes: `POST /api/pauses`, `pause-reason`, and invitations sent on booking with "Not this week".

**Still to do**

1. **Load the cast's snapshot into the deployed database.** An operator does this, because the data stays local and untracked. Without it, beat 1 has no card.
2. **Add two moments to `fixtures/moments.json`:** `dose_reached` for Fri 4 Dec 17:00 (beat 4) and `welcome_back` for Mon 14 Dec 09:00 (beat 9). The seed loads that file into the private store, and `GET moment` reads it there.
   - These are already scripted: `slow_start` (2 Dec 12:25), `afterwards` (13:45), `ease_off` (13:50) and `standing_offer` (8 Dec 09:00).
   - Beat 3 starts at 13:45, when "How did it go?" shows, not at 13:50.
   - The fixture also has `friend_going` on Thu 3 Dec 09:00, which no beat uses. Either drop it, or let Next step pass it by.
3. **Add sessions for the week of 14 December.** The seed covers only `demoWeek` and `nextWeek`. Add a third week to the loops in `seed.ts`.
4. **Phone-to-phone check-in** (beats 2, 4 and 8). A check-in is still the club's QR (`method: "qr"`) or its 6-digit code, and scanning a friend's Profile QR adds a friend. This needs a phone change, so it must land before the 15:30 mobile lock. Fallback, which works today: on stage, each pair scans the club's sticker QR, held up by the narrator.
5. **Make the clock's steps the script's steps.** `apps/web/src/demo-steps.ts` takes them from the moment times in `fixtures/moments.json`. It should list the twelve clock times above, with 13:45 for beat 3.
6. **Check-ins and "together" on the projector** (beats 2, 4 and 8). `/projector` gets them from `GET /api/projector/current`, which still returns a fixture. Until that route is real, the stream shows the companion's lines but not the check-ins.

## Open

1. **How long is the demo slot?** *Recommended:* four minutes for the beats, leaving a minute for the opening and the close. Twelve beats at about 20 seconds each.
2. **Live or scripted for Marc and Léa?** *Recommended:* live, on their real phones, for check-ins and Léa's pause and booking; scripted as a fallback (rows with `source = 'history'` at the same times) if a phone fails.
3. **Does Marc's own slow start show?** His data has one too. *Recommended:* not in the demo, so the room follows one story.
4. **Undo on stage?** *Recommended:* mention the undo window at beat 7 but don't press it: it would cancel beat 8.
