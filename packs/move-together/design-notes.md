# Move Together: design reference

Read off the 15 restyled artboards (page "Restyled (club card)") of the design "Move Together screens (our copy)", version of 27 Nov 2026, 18:27. The artboards themselves are not in this repo. This file carries the look in a form a native build can use: values, components, and what each screen says.

The source is web markup. Nothing here is code to reuse.

## Palette

| Token | Value | Used for |
| --- | --- | --- |
| `g` | `#E9EEE6` | Screen background |
| `p` | `#FBFCF7` | Cards, sheets, the tab bar ("paper") |
| `ink` | `#13241C` | Text, strokes, avatar rings |
| `ink2` | `#43554B` | Secondary text |
| `gr` | `#0E5A45` | Primary buttons, the plan card, the success screen, the club screen, the landing band |
| `gr2` | `#C9E2D3` | Secondary text on green |
| `y` | `#F6C945` | Berries, stamps, the check-in button, "waiting" chips |
| `mint` | `#CFE5D7` | Notes, "done" chips, icon tiles |
| `warm` | `#FBEFC2` | The invitation card, the review banner, a newly added limit |
| `ln` | `rgba(19,36,28,.18)` | Hairlines |

Avatars are flat coloured discs with an initial: Sophie `#F6C945`, Marc `#8FD3B4`, Léa `#F2A77E`, Tom `#A8C8EE`.

## Type

One family: **Bricolage Grotesque** (a Google variable font with optical-size, width and weight axes).

| Style | Size / line | Weight | Width | Used for |
| --- | --- | --- | --- | --- |
| Display 1 | 38 / 1.0 | 800 | 75% | Screen titles ("Hi Sophie"). Up to 52 on hero titles |
| Display 2 | 28 / 1.05 | 800 | 75% | |
| Display 3 | 24 / 1.1 | 800 | 75% | Section titles |
| Numbers | varies | 800 | 75% | Berries, multipliers, times, prices |
| Title | 17 / 1.25 | 700 | normal | Row and card titles |
| Body | 16 / 1.4 | 400 | normal | |
| Meta | 15 / 1.4 | 450 | normal | Secondary lines, `ink2` |
| Small | 14 / 1.4 | 450 | normal | Captions, `ink2` |

The condensed display style comes from the font's width axis. *Verify* how to get it in React Native: a variable axis may not be available there, and static condensed cuts may be needed.

## Shape and motifs

- **Radii:** 8 on cards, buttons and tiles, 5 on chips.
- **Borders:** a 1 px hairline on cards. A dashed 1.5 px ink border means paused or waiting. Avatars carry a 2 px ink ring.
- **The club card:** dashed "perforation" lines with a half-circle notch at each end, as on a ticket. Used on the plan card, the landing steps and the landing hero card.
- **The stamp:** a yellow disc with a green tick inside a thin ring, tilted about 8°. It marks a session done. On arrival it "presses" in: scale 1.7 to 0.94 to 1 over 0.5 s, and no animation when reduced motion is on.
- **Icons:** Berries are three discs and a stem. A streak is two overlapping circles. Paused is two vertical bars.

## Components

| Component | Look |
| --- | --- |
| Primary button | Green fill, white text, 700. Large variant: 18 px text |
| Ghost button | Transparent, 1.5 px ink outline |
| Chip | Paper with a hairline. Variants: Berries (yellow, large number), ok (mint), warn (yellow), paused (dashed outline), "created by" (ink fill, paper text) |
| Plan card | Green, white text, three stamp slots, a perforated footer with the next session |
| Invitation card | `warm`, an activity illustration with the friend's avatar, two buttons side by side |
| Friend card | 132 wide, in a horizontal scroller: avatar, name, multiplier, weeks together. Dashed when paused |
| List row | Illustration or time on the left, title and meta, price and friend count on the right |
| Note | Mint box with an info or lock icon. Carries the privacy sentences |
| Tab bar | 88 high, paper. Home, Sessions, a raised yellow check-in button in the centre, Check-up, Profile |

## Screens, and what they say

**Home.** "Hi Sophie", the date, 245 Berries. Plan card: "Your plan this week", "1 of 3 sessions", "Approved by Claire, your physio", "Next: Pilates today, 12:30, with Marc". Invitation: "Marc is going to Pilates today at 12:30. Join him if you're up for it." with "Join Marc" and "Not this week". "Going together": Marc ×1.5 (week 5), Léa ×1.2 (week 2), Tom ×1.3 ("Paused, it's safe"). "Picked for you": Pilates, Collective République, today 12:30, 12 €, 2 friends. Nordic walking, Bois de Vincennes, Thu 18:30, free, 1 friend.

**Session times.** A green illustrated header. "Pilates", "Collective République · 3e · 12 € a session". Chips: "Inside your plan", "Low impact", "Beginner friendly". A day strip (Wed 2 to Mon 7). Times: 12:30 (6 spots left, 2 friends, selected), 18:00 (1 friend), 19:30 ("No friends yet"). Note: "Counts only friends who share their sessions. You pay the club directly." Button: "Continue with 12:30".

**Checked in together.** Full green. The stamp, three avatars, "You showed up together", "You, Marc and Léa · Pilates · 12:31", "+15" with "10 × 1.5". Sheet: "With Marc, week 6 together, next week ×1.6", "With Léa, week 3 together, next week ×1.3", "Your plan this week, 2 of 3", "Done".

**Club screen** (1440 × 810, green). Left: the QR on a paper card, the code "482 716", "Scan to check in", the session line, and an address. Right: three large avatars pressing in one after another, "Sophie, Marc and Léa showed up together", "Week 6 · ×1.5, Sophie and Marc's streak", "+42 Berries for the group", and "Shared screen: no plans, pain scores or health reasons, ever."

**Clinician page, review.** "Sophie D.", "Chronic low back pain · finished Alan's 2-week back programme on 27 Oct". Banner: "Needs review · week 6 check-up", her words in quotes, "Pain 5 of 10, up from 3. Already done: streaks paused, invitations off, next picks gentler." Main card: "Updated plan. Drafted by the agent from the check-up. Nothing changes until you approve." Limits each carry a source badge ("HAS 2024", or "Check-up" for the new one). Dose field: "Was 3. The HAS sheet gives no number: you decide." Activity types: swimming, Pilates, Nordic walking. Buttons: Approve, Edit, Dictate changes. Side: "16 of 18 sessions, 89%" as a grid of stamps, with "Week 4 under dose, reason given: no time", and a weekly pain chart (6, 5, 5, 4, 3, 5).

**Clinician page, first approval.** Chip "First plan · not approved yet". "Drafted by the agent from the HAS guidance. Nothing changes until you approve." Dose 3. Two side cards: "Before you approve" and "After you approve".

**Landing page.** A green band with the wordmark and "Hackathon prototype · made-up data". Headline: "Alan's back programme gets you moving in 14 days at home. We keep you moving for months, together." Three steps: a clinician approves your plan, you go with friends, you check in together. The team line and the disclaimer box.

**Change-list states.** Home before a plan is approved ("Waiting for approval", suggestions marked "Not personalised"). Marc's Home and Profile with the streak paused ("Your streak with Sophie is paused. Week 5 is safe, and it picks up the next time you go together."). Sessions on Saturday, with the walk "Created by Marc". The page a check-in link opens ("You're checked in, Sophie", "Marc is already in"). The check-up's fixed message ("Please contact a doctor about this today. If it feels urgent, call 15 or 112.", with call buttons). My week (a week strip and an agenda). The reason picker after "Not this week" (No reason, Busy week, Away, Not feeling up to it, My back hurts, Something else).

## Found while reading, for the second design pass

1. **Four must-have phone screens have no restyled version:** Confirm booking, Check in, Weekly check-in and Profile. The restyled screens link to the old ones.
2. **Marc and Léa appear as friends** on Marc's Home and Profile (×1.4, week 4, 9 sessions together). Spec 7 says they are not friends, which is what makes the group total 42. One of the two has to change.
3. **An address is printed** on the club screen and the check-in link page. No address is registered, and the name is not final.
4. **The landing page says "built this in a weekend".** The hackathon is one day.
5. **"The page a check-in link opens"** was drawn for a web member page. With a native app and an in-app scanner, decide whether it becomes an in-app confirmation or goes.
6. **"Dictate changes"** is still on the clinician page. The change list said to remove voice controls unless voice works on the day.
