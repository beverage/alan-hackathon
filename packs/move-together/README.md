# Pack: Move Together

Our idea for the Alan AI Health Hack, entered for challenge 2 (a game) with challenge 3 (wearables) covered. The idea is Hlib's. This folder holds the documents, the scaffold's tables, seed and fixtures, and one card per lane.

## The idea in one paragraph

Alan's back pain programme runs for two weeks at home. Move Together is what comes after: a clinician approves a plan (limits, a weekly dose, activity types), an agent ranks real sessions near the member inside that plan, the member goes with friends, they check in together at the club, and showing up together grows a shared streak and earns Berries. Once a week the member answers a check-up. If pain goes up, plain code pauses the streaks, stops invitations, flags the clinician with the member's own words and makes the next list gentler.

The demo story runs on Wednesday 2 December 2026 at 12:25, Paris time: Sophie, her friends Marc and Léa, and the clinician Claire, with Pilates at Collective République at 12:30.

## What is here

| File | What |
| --- | --- |
| `thryve-plan.md` | **Read first.** The kickoff's outcome, the Thryve wearable data (rules, definitions, work packages T1 to T6, checks) and what it changes. It wins over `specs.md` and the list below where they disagree |
| `specs.md` | The team's specs doc, exported 27 Nov 2026 (revision 41): agenda and meeting notes, assumptions, shared data and routes, infrastructure, specs 1 to 7, three stretch goals, engagement signals, screen changes, open points |
| `design-notes.md` | The restyled look as values and components, what each restyled screen says, and six points for the second design pass |
| `fixtures/timetable.json` | The seed's clubs and sessions, version 2: 18 activity types, 23 fictional Paris clubs, 47 weekly sessions, with hours moved to follow when effort starts in the wearable data (aggregate counts only, no row of the dataset) |
| `cards/*.md` | **Start here when you pick up a lane:** `data`, `ai`, `game`, `screens`. Each names its specs, the files it starts from, its first check and who it waits for |
| `schema.sql`, `seed.ts` | One table per record, safe to run twice. The seed puts in the four demo people, the timetable as dated sessions for the demo week and Sophie's plan. The history comes with T2 |
| `fixtures/*.json` | One made-up example per route response and per AI function output, in the demo story. The stub routes return them, and the stub provider answers with them. `fairplay.json` holds the totals over all users from section 6 of the plan |

The code that goes with it: `packages/shared/src/move-together.ts` (every shape), `apps/web/app/api/` (17 routes, all stubs except the demo clock), `apps/web/src/server/move-together-ai.ts` and `move-together-words.ts`, the phone screens in `apps/mobile/src/app/`, and the pages `/projector`, `/clinician/[id]` and `/fairplay`.

## What is not here yet

- **Concept v6,** which the specs follow. It is Hlib's document. Concept v5 below is the last version in Alex's account.
- **The design files themselves.** `design-notes.md` describes the restyled look, but the artboards are not in this repo. See the next section.

## The design

"Move Together screens (our copy)" is a design in Alex's account, last changed on 27 Nov at 18:27. It has two pages.

**Page "Faithful copy + change list"** (21 artboards, Hlib's original look):

| Group | Artboards |
| --- | --- |
| Member app | 1 Home · 2 Session times · 3 Confirm booking · 4 Check in · 5 Checked in together · 6 Weekly check-in · 7 Profile · 8 Plan assistant (stretch) |
| Big screens | Club screen · Clinician page · Clinician page, first approval · Landing page |
| Change-list states | 1b Home, no assistant card · 1c Home before a plan is approved · 1d Marc's Home, streak paused · 7b Marc's Profile, streak paused · 2b Sessions on Saturday · 4b Page the check-in link opens · 6b Check-up, contact a doctor · 9 My week · 1e Not this week, reason |

**Page "Restyled (club card)"** (15 artboards, the new look):

| Group | Artboards |
| --- | --- |
| The demo path | Home · Session times · Checked in together |
| Big screens | Club screen · Clinician page · Clinician page, first approval · Landing page |
| Change-list states | Home before a plan is approved · Marc's Home, streak paused · Marc's Profile, streak paused · Sessions on Saturday · Page the check-in link opens · Check-up, contact a doctor · My week · Not this week, reason |

**Not restyled:** Confirm booking, Check in, Weekly check-in and Profile, which are all must-have screens, and the stretch assistant.

The artboards are HTML files inside the design (`project/<Name>.dc.html`, restyled ones prefixed `R`), with their positions in `project/canvas.json`. They are web markup, so for the native app they are a visual reference, not code to reuse.

## Links

These open in Alex's account and may not be readable by an agent.

| Document | Link |
| --- | --- |
| Specs (source of `specs.md`) | https://claude.ai/artifact/56XjSRcwFbL56cbaPQTxvw |
| Screens, our copy | https://claude.ai/artifact/TwzVVMJLsRre4WHLjvaB5R |
| Screens, Hlib's original | https://claude.ai/artifact/SWwGV8L9MSj1SNAgMjWMJy |
| Concept v5 (background) | https://claude.ai/artifact/MJZuBRZCNeMdrF3gq7Rp1Z |
| Team kickoff: working rules | https://claude.ai/artifact/L7fuzqL1g61unGwj2vvEx5 |
| Specs for Saturday: the plan | https://claude.ai/artifact/LdzjmigdV7aYFcnE8DmKbf |

## Rules that hold for every screen and text

- **Wording:** "recommended" and "the approved plan". Never "prescribed", "therapy" or "treatment".
- **Two words for two things:** "check-in" is the scan at the club, "check-up" is the weekly pain question.
- **Friends never see a reason.** A friend sees "paused", with no reason and no sign of who paused. Shared text carries no health word.
- **The model suggests, plain code checks and counts.** Fixed safety sentences come from a template file, never from the model.
- **Medical limits in the examples come from HAS guidance** on prescribing physical activity. The team wants a clinician to review them on the day.
- **Every public surface says so:** a hackathon prototype with made-up data, not an Alan product, not medical advice.

## What Friday night's decisions change in the specs

The specs were written for a web member page. Where they disagree with this list, the list wins (and `thryve-plan.md` wins over both):

1. **Phone screens are native screens** in the Expo app, not pages under `/member`.
2. **"No login, member chosen in the address"** becomes a demo-member picker inside the app.
3. **Check-in:** the in-app scanner is the main path, and the typed 6-digit code stays as the fallback. The QR still carries a link, so a phone without the app lands on a page.
4. **Voice:** the app can use the microphone. Whether to build a voice button is open.
5. **Deploy:** Qovery, through the organisers' environment. The specs' Vercel steps and pinned version need a Qovery equivalent.
6. **Unchanged:** the AI functions, the records, the routes, the 2-second polling, the club screen at `/projector` and the clinician page.

## After the event

Delete `data/thryve/`, `data/move-together/` and every table that holds rows derived from the Thryve dataset. Its terms allow it for the hackathon only.

## Scaffold time

20 minutes, from 10:31 to 10:51 on Saturday 28 November, against a target of 10. That covers the schemas, tables, seed, fixtures, 17 routes, the client, the AI functions, 7 phone screens, 3 pages, 4 cards and the checks. The cut features (the landing page, the calendar, sessions created by members, the plan assistant) were left out.
