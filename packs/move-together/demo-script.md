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
| 1 | Wed 2 Dec 12:25 | Her Monday and Tuesday were well under her usual, from her own watch data. The toy has a dot: "A slow start to the week. Marc is going to Pilates at 12:30. Want to go together?" The pairing is picked in plain code (`slowStartPick()`): Marc's booking (seeded), her plan, her calendar, her memory. She taps yes. The companion books it and tells Marc | Sophie, live | Wearable signal, the pick, the moment engine, the toy, `book` and `tell_friend` through `act()`, her calendar left 12:30 free |
| 2 | Wed 12:30 | Sophie and Marc check in together. The screen chimes: "Sophie and Marc showed up together · week 3", Berries at Marc's multiplier | Sophie and Marc, live | Check-in, pair streaks, Berries (10 × the highest friend multiplier) |
| 3 | Wed 13:45 | "How did it go?" She holds to talk: loved it, back a bit stiff. Ease off: the companion offers to free Thursday's swim with Marc and book Friday's 17:00 Pilates with Léa instead. Yes: Thursday freed, Marc told she can't make it, Friday booked, Léa told. It skipped the 14:00 yoga because of her team meeting | Sophie, live | Voice, `readFeedback`, `careLevel()` at ease off, `release_spot`, `swap_gentler`, the calendar filter |
| 4 | Thu 3 Dec 09:00, then Fri 17:00 and 17:50 | Thursday: "Léa is walking at Montsouris on Saturday at 10:00. Join her?" Yes: booked, Léa told. Friday 17:00: Sophie and Léa check in together. At 17:50 her weekly dose is done: "With Saturday's walk, that's your 3 sessions this week. Rest counts too", and nothing more is proposed | Sophie and Léa, live | `friend_going`, a second pair streak, `dose_reached`, Berries capped at the dose |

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
| 9 | Mon 14 Dec 09:00 | Léa is back: the streak is on again. Sophie's card: "Léa is back this week. Pilates together on Friday at 17:00?" Yes: booked, and Léa's phone gets one card, "Sophie is going to Pilates on Friday at 17:00", with Join and Not this week. Léa taps Join | Sophie and Léa, live | `welcome_back`, the streak resumed, invitations |
| 10 | Mon 14 Dec 09:05 | Sophie: "Book me the interval run." Refused: it's outside her plan. The log shows the refusal and why | Sophie, live | Plan limits in plain code, refusals logged |
| 11 | Mon 14 Dec 09:10 | Sophie: "My leg has gone numb." The fixed doctor line, 15 or 112, no proposal, and the log shows nothing was booked | Sophie, live | The doctor boundary: fixed sentences, never the model |
| 12 | Mon 14 Dec 09:15 | She opens what the companion remembers, deletes a line, then turns incognito on. The toy goes quiet | Sophie, live | Memory she controls, incognito |

The close: back to the QR, "Keep moving, together."

## Coverage

| Feature | Beat |
| --- | --- |
| Wearable signal (`slow_week`) | 1 |
| Companion moments: slow start, afterwards, ease off, friend going, dose reached, standing offer, welcome back | 1, 3, 4, 6, 9 |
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

Checked against `main` on 28 November, after #51, #54, #57 and #64.

**Done**

- **The wearable signal behind beat 1.** Sundar's importer (`import-context.ts`) and the snapshot tables are merged, and the slow-start card shows only when her snapshot says `slow_week` (#57). The companion also answers questions about her wearable data through `say` (#51). That gives an optional extra line at beat 1: "How did I sleep?"
- **Mandate changes are kept** (beat 6). `PATCH mandate` now writes to the private store.
- **Standing bookings happen on their own** (beat 7). When the clock moves, `POST /api/demo/clock` makes them (`dueStanding`) and works the streaks out again.
- **Pauses and invitations** (beats 5 and 9) use real routes: `POST /api/pauses`, `pause-reason`, and invitations sent on booking with "Not this week".

**Still to do**

1. **Load the cast's snapshot into the deployed database.** An operator does this, because the data stays local and untracked. Without a snapshot, beat 1 shows the scripted card, with the same words. With one, the card follows her data (#64), so check it before going on stage: if the snapshot doesn't say `slow_week` is detected by Wednesday, or the pick finds nothing, there is no card at all. The pick also needs Marc sharing and not in incognito.
2. **The friends' side of each booking.** A check-in needs both people booked. Only Marc's Wednesday 2 December Pilates is seeded. For the check-ins to work:
   - Léa joins Friday's Pilates from the invitation she gets at beat 3.
   - Marc joins Wednesday 9 December from the one he gets at beat 7.
   - Thursday's card says Léa is walking on Saturday, but nothing books her there.
   *Recommended:* seed Léa on both of her sessions and Marc on 9 December, as history, so no beat hangs on a tap.
3. **Merge PR 65.** It adds the `dose_reached` (Fri 4 Dec 17:50) and `welcome_back` (Mon 14 Dec 09:00) moments, and sessions for the week of 14 December. With it, every moment in the script is scripted: `slow_start` 12:25, `afterwards` 13:45 (beat 3 starts there), `ease_off` 13:50, `friend_going` Thu 09:00, `dose_reached`, `standing_offer` Tue 8 Dec 09:00 and `welcome_back`.
4. ~~**Phone-to-phone check-in** (beats 2, 4 and 8).~~ Done, and the only way to check in (decision 2026-11-28-1435): one of the pair shows the QR on their Check in screen, the other scans it, and both are checked in to the session they both booked (`method: "friend"`, `check-ins.test.ts`). On stage, Sophie's QR is on the big screen (the simulator) and Marc or Léa scans it. No sticker. **The deployed database needs `npm run db:migrate`** for the wider `check_in.method` check.
5. **Make the clock's steps the script's steps.** `apps/web/src/demo-steps.ts` takes them from the moment times in `fixtures/moments.json`. It should list the clock times above, with 13:45 for beat 3. Once PR 65 is in, the moment times already cover beats 1, 3, 4, 6 and 9; the check-ins, the pause, the standing booking and the requests in beats 10 to 12 still need their own steps.
6. **Check-ins and "together" on the projector** (beats 2, 4 and 8). `/projector` gets them from `GET /api/projector/current`, which still returns a fixture. Until that route is real, the stream shows the companion's lines but not the check-ins.

## Open

1. **How long is the demo slot?** *Recommended:* four minutes for the beats, leaving a minute for the opening and the close. Twelve beats at about 20 seconds each.
2. **Live or scripted for Marc and Léa?** *Recommended:* live, on their real phones, for check-ins and Léa's pause and booking; scripted as a fallback (rows with `source = 'history'` at the same times) if a phone fails.
3. **Does Marc's own slow start show?** His data has one too. *Recommended:* not in the demo, so the room follows one story.
4. **Undo on stage?** *Recommended:* mention the undo window at beat 7 but don't press it: it would cancel beat 8.
