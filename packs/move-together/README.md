# Pack: Move Together

Our idea for the Alan AI Health Hack, entered for challenge 1 (a companion that remembers, acts and speaks first) and challenge 2 (a game). The idea is Hlib's. This folder holds the documents, the scaffold's tables, seed and fixtures, and one card per lane.

Start with the [hackathon brief and data rules](kickoff.md) for the event criteria, our demo cast and what belongs in Git.

## The idea in one paragraph

Alan's back pain programme runs for two weeks at home. Move Together is what comes after: a clinician approves a plan (limits, a weekly dose, activity types), and a small companion inside a social app speaks first at the right moment. It proposes real sessions near the member inside that plan, ideally with a friend who is going, books on a yes, asks how it went, and remembers. The member goes with friends, they check in together at the club, and showing up together grows a shared streak and earns Berries. Plain code decides when to ease off and when to say "talk to a doctor", in fixed sentences. Her personal data stays in a private store that no friend, club or clinician route can reach, and nothing goes to a practitioner automatically.

The demo story runs on Wednesday 2 December 2026 at 12:25, Paris time: Sophie, her friends Marc and Léa, and the clinician Claire, with Pilates at Collective République at 12:30.

## What is here

| File | What |
| --- | --- |
| `companion.md` | **Read first.** The 11:40 decision: challenges 1 and 2, the privacy boundary, the moment engine, the doctor boundary, the Berries economy, the feed, the demo stepped with the clock, and the checks. It wins over every other file here |
| `thryve-plan.md` | The kickoff's outcome and the Thryve wearable data (rules, definitions, work packages T1 to T6, checks). Partly replaced by `companion.md`; it wins over `specs.md` and the list below |
| `specs.md` | The team's specs doc, exported 27 Nov 2026 (revision 41): agenda and meeting notes, assumptions, shared data and routes, infrastructure, specs 1 to 7, three stretch goals, engagement signals, screen changes, open points |
| `design-notes.md` | The restyled look as values and components, what each restyled screen says, and six points for the second design pass |
| `fixtures/timetable.json` | The seed's clubs and sessions, version 2: 18 activity types, 23 fictional Paris clubs, 47 weekly sessions, with hours moved to follow when effort starts in the wearable data (aggregate counts only, no row of the dataset) |
| `cards/*.md` | **Start here when you pick up a lane:** `data`, `ai`, `game`, `screens`. Each names its specs, the files it starts from, its first check and who it waits for |
| `schema.sql`, `seed.ts` | One table per record, safe to run twice: server data, and the private store (`private_*`). The seed puts in the four demo people, the timetable as dated sessions for the demo week and Sophie's plan. The history comes with T2 |
| `impact.md` | What we can claim about health impact, and on what evidence: the event study on the wearable dataset (totals only), what it cannot show, the impact page's assumptions against those numbers, the published evidence with links, and the pilot that would prove it |
| `routes.md` | Every API route: method, shapes, real or stub, owner, the client method and the screen that calls it |
| `fixtures/*.json` | One made-up example per route response and per AI function output, in the demo story. The stub routes return them, and the stub provider answers with them. `moments.json` holds the companion's cards for the demo week, picked by the demo clock. `fairplay.json` holds the totals over all users from section 6 of the plan |

The code that goes with it: `packages/shared/src/move-together.ts` (every shape), `apps/web/app/api/` (24 Move Together routes; `routes.md` says which are real), `apps/web/src/server/move-together-ai.ts`, `move-together-words.ts` (fixed sentences and the doctor boundary), `move-together-delegate.ts` (the mandate check every action passes) and `move-together-private.ts` (the only module that touches the private store), the phone screens in `apps/mobile/src/app/` (including `companion.tsx`, `memory.tsx`, `feed.tsx`, `actions.tsx` and `mandate.tsx`), and the pages `/projector`, `/clinician/[id]` and `/fairplay`.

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
- **Words:** "check-in" is the scan at the club. The companion's questions are "moments"; there is no weekly check-up any more.
- **Friends never see a reason.** A friend sees "paused", with no reason and no sign of who paused. Shared text carries no health word.
- **The member hears first.** A friend hears only when she taps to join, or when she has switched on "Friends may nudge me".
- **The model suggests, plain code checks and counts.** Fixed safety sentences come from a template file, never from the model. The companion never names a condition, never interprets a symptom, never mentions medication and never changes the plan.
- **Never write "everything stays on the device":** the model runs in the cloud through the gateway.
- **Medical limits in the examples come from HAS guidance** on prescribing physical activity. The team wants a clinician to review them on the day.
- **Every public surface says so:** a hackathon prototype with made-up data, not an Alan product, not medical advice.

## What Friday night's decisions change in the specs

The specs were written for a web member page. Where they disagree with this list, the list wins (`thryve-plan.md` wins over both, and `companion.md` over all three):

1. **Phone screens are native screens** in the Expo app, not pages under `/member`.
2. **"No login, member chosen in the address"** becomes a demo-member picker inside the app.
3. **Check-in:** the in-app scanner is the main path, and the typed 6-digit code stays as the fallback. The QR carries a link into the app (`<scheme>://f/<code>`), so the iPhone camera opens the app and does the same exchange; a phone without the app does nothing with it.
4. **Voice:** the app can use the microphone. Whether to build a voice button is open.
5. **Deploy:** Qovery, through the organisers' environment. The specs' Vercel steps and pinned version need a Qovery equivalent.
6. **Unchanged:** the 2-second polling and the club screen at `/projector`. The AI functions, the records and the routes changed with `companion.md`; the clinician page is a nice to have.

## After the event

Delete `data/thryve/`, `data/move-together/` and every table that holds rows derived from the Thryve dataset, the `private_*` tables included. Its terms allow it for the hackathon only.

## Scaffold time

20 minutes, from 10:31 to 10:51 on Saturday 28 November, against a target of 10. That covers the schemas, tables, seed, fixtures, 17 routes, the client, the AI functions, 7 phone screens, 3 pages, 4 cards and the checks. The cut features (the landing page, the calendar, sessions created by members, the plan assistant) were left out.

## Private companion lookup

### How Mo joins a member to wearable history

Mo starts with the current member’s ID, finds the assigned wearable source, and reads its latest snapshot on or before the requested demo day. A source can be imported before it is assigned to a member.

[![Mo’s member-to-wearable joins, columns and keys](../../docs/diagrams/companion-context.svg)](../../docs/diagrams/companion-context.svg)

[Open the full PostgreSQL diagram](../../docs/diagrams/database-schema.svg) to inspect all tables and foreign keys. Both diagrams are generated from the migrated schema. The pre-commit hook refreshes them when schema inputs change, and CI checks every PR. Run `npm run schema:diagrams` to regenerate them manually.

Deleting an app user also deletes their member profile. Deleting the member clears the wearable assignment and preserves the source history. Deleting the wearable source also deletes its snapshots.


Run the migration and seed the demo members, then import the prepared snapshots. Postgres keeps one snapshot per source and date. Assign an imported source once by setting its foreign key `private_wearable_source.member_id` to the member's app ID. A private import can supply an optional `members` object keyed by source ID to apply those assignments in the same transaction. Both IDs are unique in that table. Subsequent imports preserve assignments, and unassigned sources are unavailable to the companion.

```sh
npm run db:migrate
npm run db:seed
node --env-file-if-exists=.env packs/move-together/import-context.ts <snapshot-path>
node --env-file-if-exists=.env scripts/companion-context.ts sophie 2026-12-02 "How was my sleep?"
```

A server-side companion can call `lookupForQuestion(sql, provider, memberKey, asOfDay, question)` in `apps/web/src/server/companion-context.ts`. Bind the member key to a trusted session and the day to the demo clock. An explicit tool call can use `readCompanionContext` with one of `steps`, `sleep_minutes`, `resting_hr_bpm`, or `slow_week`. The result includes the snapshot date, coverage and evidence when present. A missing member or future-only snapshot returns unavailable. Include this table in post-event data deletion.

**In the app today:** `POST /api/members/[id]/say` answers a question that names steps, sleep, heart rate or a slow week with `wearableAnswer()`: plain code and the fixed `wearable*` sentences in `move-together-words.ts`, no model call. `db:reset` drops the snapshots and the links, so run the import again after a reset, with a `members` map in the snapshot (sophie, marc and lea to their sources in `data/move-together/cast.md`). Source ids stay out of tracked files: the guard refuses them.

### Rehearse a wearable check-in locally

Use a local Postgres database where you can create schemas. Export its URL as `REHEARSAL_DATABASE_URL` in your shell. Run one scenario from the repository root.

```sh
npm run companion:rehearse -- steps
npm run companion:rehearse -- ordinary
npm run companion:rehearse -- sleep --interactive
```

The command creates a fresh schema and a member called **Wearable rehearsal (synthetic)** with sharing off. It loads three invented snapshots for June 2–4, 2026, advances the companion's event rules to 09:00 each day, and prints the same card the member would see or “Quiet.” **steps**, **sleep**, and **resting-hr** model a sustained change against that member's previous 28-day baseline. **ordinary**, **single-day**, **sparse**, and **stale** exercise cases where Mo should stay quiet. These scenarios use no Thryve files or member assignments from your app.

For phone testing, run with `--interactive` and leave the terminal open. In another terminal with the same local database URL exported, run the web-server command it prints. In the phone's Settings, point the API address to that computer's LAN address on port 3001. Choose **Wearable rehearsal (synthetic)** in the member picker and open **Companion**. The third morning is pinned so you can inspect the result. The rehearsal member has no friends and is separate from the projector cast. Stop the web server, restore the phone’s usual API address, and press Enter in the rehearsal terminal to drop the temporary schema. The default CLI run removes the schema immediately.
