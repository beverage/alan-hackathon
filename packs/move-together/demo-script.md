# The demo script (draft)

Three weeks of Sophie's life, from Monday 30 November to Sunday 20 December 2026, played on stage in about four minutes by moving the demo clock. *Draft, Saturday 28 November, beats checked against the cast's snapshot and history in the deployed database that afternoon: the team still has to agree it.* Where this disagrees with `companion.md` section 8, this file is the proposal that would replace it.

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

Use the desk to advance to each time. The friends’ initial bookings are seeded. Check-ins, answers and pauses during the rehearsal determine which cards appear.

### Week 1: a slow start (30 November to 6 December)

| # | Clock | What happens | Who acts | Shows |
| --- | --- | --- | --- | --- |
| 1 | Wed 2 Dec 12:25 | Her Monday and Tuesday were well under her usual, from her own watch data. The toy has a dot: "A slow start to the week. Marc is going to Pilates at 12:30. Want to go together?" The pairing is picked in plain code (`slowStartPick()`): Marc's booking (seeded), her plan, her calendar, her memory. Léa is booked on the same Pilates in her history; the card names Marc because her memory says she likes going with him, and it names one friend. She taps yes. The companion books it and tells Marc | Sophie, live | Wearable signal, the pick, the moment engine, the toy, `book` and `tell_friend` through `act()`, her calendar left 12:30 free |
| 2 | Wed 12:30 | Sophie and Marc check in together: Marc scans her QR. The screen chimes: "Sophie and Marc showed up together · week 3", 12 Berries (10 × their ×1.2). Léa is in the class too; she doesn't scan, so the room follows one pair, and her week with Sophie comes on Friday | Sophie and Marc, live | Check-in, pair streaks, Berries (10 × the highest multiplier among the friends there) |
| 3 | Wed 13:45 | "How did it go?" She holds to talk: loved it, back a bit stiff. Ease off: the companion offers to free Thursday's swim with Marc and book Friday's 17:00 Pilates with Léa instead. Yes: Thursday freed, Marc told she can't make it, Friday booked, Léa told. It skipped the 14:00 yoga because of her team meeting | Sophie, live | Voice, `readFeedback`, `careLevel()` at ease off, `release_spot`, `swap_gentler`, the calendar filter |
| 4 | Thu 3 Dec 09:00, Fri 17:00, then Sat 10:00 and 10:45 | Thursday: "Léa is walking at Montsouris on Saturday at 10:00. Join her?" Yes: booked, Léa told. Friday 17:00: Sophie and Léa check in together. Saturday at 10:00, Sophie checks in to the walk. Advance to 10:45, when her third attended session finishes. Mo acknowledges the completed week and leaves room for rest | Sophie and Léa, live | `friend_going`, a second pair streak, `dose_reached`, Berries capped at the dose |

### Week 2: it becomes a habit (7 to 13 December)

| # | Clock | What happens | Who acts | Shows |
| --- | --- | --- | --- | --- |
| 5 | Mon 7 Dec 09:00 | Léa wants a quiet week and pauses it from her Profile. Sophie's lane shows the streak with Léa paused, with no reason. Léa gets no invitations this week, and keeps the Thursday yoga she booked on her own: a pause is from friends, not from moving | Léa, live | Pauses, privacy (friends never see why) |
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

Checked against `main` after #72, and against the deployed database on 28 November (read only, through `qovery port-forward`).

**Done**

- **The wearable signal behind beat 1.** Sundar's importer (`import-context.ts`) and the snapshot tables are merged, and the slow-start card shows only when her snapshot says `slow_week` (#57). The companion also answers questions about her wearable data through `say` (#51). That gives an optional extra line at beat 1: "How did I sleep?", and her data makes it a good-news answer.
- **The cast's snapshot is in the deployed database**, one per member per demo Wednesday, with the history (bookings, check-ins, streaks, Berries) behind it. Sophie's Wednesday 2 December snapshot says `slow_week` is detected, and the pick finds Marc: beat 1 holds.
- **The friends' side of each booking.** The history books Léa on Friday's 17:00 Pilates and Saturday's 10:00 Montsouris walk, and Marc on Wednesday 9 December, so no check-in hangs on a tap.
- **The streaks add up.** Sophie and Marc start the demo at 2 weeks, so beat 2 is week 3 and beat 8 week 4.
- Clock steps derive cards from the rehearsal’s database events. Skipping a check-in also skips its attendance follow-up.
- **The deployed database is at `main`** (28 November, with #75): migrated, seeded and reset, and the import untouched. The sessions for 14 to 20 December are in (beats 9 to 12), Sophie's Thursday swim with Marc is back (beat 3 frees it), and the leftover booking on Wednesday's 14:00 yoga is gone. After the reset, the deployed app gives the slow-start card naming Marc at Wednesday 12:25.
- **Mandate changes are kept** (beat 6). `PATCH mandate` now writes to the private store.
- **Standing bookings happen on their own** (beat 7). When the clock moves, `POST /api/demo/clock` makes them (`dueStanding`) and works the streaks out again.
- **Pauses and invitations** (beats 5 and 9) use real routes: `POST /api/pauses`, `pause-reason`, and invitations sent on booking with "Not this week".

**Still to do**

1. ~~**Bring the deployed database up to `main`.**~~ Done on 28 November (see above). **After any later change to the seed, do it again**: the container's `setup` seeds only an empty database, so an operator runs, through `qovery port-forward`, `npm run db:migrate`, then `npm run db:seed` (it only inserts and updates, so the import stays), then the demo reset (`POST /api/demo/reset`). Never `db:reset` there: it drops the schema, and the import with it.
2. **Check beat 1 again before going on stage**, on the deployed app: the card follows her data (#64), so it shows only while her snapshot says `slow_week`, Marc shares and isn't in incognito, and her memory still leans to him. The check: after a reset, `GET /api/members/sophie/moment` gives the slow-start card naming Marc.
3. ~~**Merge PR 65.**~~ Done (see above).
4. ~~**Phone-to-phone check-in** (beats 2, 4 and 8).~~ Done, and the only way to check in (decision 2026-11-28-1435): one of the pair shows the QR on their Check in screen, the other scans it, and both are checked in to the session they both booked (`method: "friend"`, `check-ins.test.ts`). On stage, Sophie's QR is on the big screen (the simulator) and Marc or Léa scans it. No sticker. The deployed database has the wider `check_in.method` check.
5. **Make the clock's steps the script's steps.** `apps/web/src/demo-steps.ts` takes them from the moment times in `fixtures/moments.json`. It should list the clock times above, with 13:45 for beat 3. Once PR 65 is in, the moment times already cover beats 1, 3, 4, 6 and 9; the check-ins, the pause, the standing booking and the requests in beats 10 to 12 still need their own steps.
6. ~~**Check-ins and "together" on the projector** (beats 2, 4 and 8).~~ Done: `GET /api/projector/current` works out the session open at the clock, who is in and who came together, from the tables. At beat 2 the stream reads "Marc and Sophie showed up together · week 3 · +24 Berries" (12 each, at ×1.2; `move-together-demo-walk.test.ts`).

## Open

1. **How long is the demo slot?** *Recommended:* four minutes for the beats, leaving a minute for the opening and the close. Twelve beats at about 20 seconds each.
2. **Live or scripted for Marc and Léa?** *Recommended:* live, on their real phones, for check-ins and Léa's pause and booking; scripted as a fallback (rows with `source = 'history'` at the same times) if a phone fails.
3. **Does Marc's own slow start show?** His snapshot says `slow_week` on Wednesday 2 December too. *Recommended:* not in the demo, so the room follows one story. A line for questions afterwards: "Marc had a slow start too; that's why the Pilates suited them both."
5. **Léa at Wednesday's Pilates** (beat 2). Her history books her there. *Recommended:* she's in the room but doesn't scan, as written. The other way, she scans too and the room sees two pairs at once, but her week with Sophie is then met on Wednesday and Friday adds no streak.
4. **Undo on stage?** *Recommended:* mention the undo window at beat 7 but don't press it: it would cancel beat 8.
