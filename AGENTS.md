# AGENTS.md

Read this page and the [hackathon brief and data rules](packs/move-together/kickoff.md) at the start of every Move Together session, then your spec and the code you touch. Claude Code and Codex both read this file.

**New on this machine, or asked to set someone up?** Use the `setup` skill first (Claude Code: `/setup`; Codex: `$setup`). It runs `npm run doctor` and works through what that reports.

## What this repo is

A hackathon base: an Expo phone app (iPhone), a Next.js web app that holds the API and the big-screen pages, one Postgres, and a model layer. It is idea-free. The idea lives in `packs/<idea>/`: specs, seed data, design notes, fixtures. **Start with the pack's `README.md`: it says which document wins** (today `companion.md`, over `thryve-plan.md` and `specs.md`). Which pack is active is set in `pack.config.ts`.

## Five rules

1. **Done means run.** Every change names the check that proves it (a test, or a run on the phone or the big screen). Report each as *passed*, *passed on simulation*, or *not run*. Run `npm run typecheck && npm test` before saying done.
2. **One agent session per worktree, never on main.** `git worktree add ../4kthisrepo-<task> -b <task>` (a sibling folder, not inside the repo: Metro would see two apps), then `npm install` there, work there, open a PR, CI must pass. The guard hooks enforce this, and block secrets.
3. **Secrets live in `.env` (filled by a person) or the host's settings.** Never in files, commands, commits or chat. Agents don't write `.env`. Private datasets (the Thryve wearable data) stay in `data/`: never committed, never in the image; load what's needed into Postgres with a seed script.
4. **The model suggests, plain code checks.** Every model call goes through `extract`, `rank` or `reply` in `@base/core` (default timeout 8 s, member chat planning and composition 30 s per call, fallback, schema check). Counts, checks, streaks, money and safety rules are plain code. Fixed sentences (safety lines, refusals) come from a `sentences()` table, never from the model.
5. **Copy the working slice.** Schema in `packages/shared/src/schemas.ts` → logic in `apps/web/src/server/` → route in `apps/web/app/api/` → client method in `packages/shared/src/client.ts` → screen that polls with `usePoll`. One test per layer. Read `apps/web/src/server/notes.ts` once and imitate it.

**Cutoffs on the day:** at 15:30 the mobile app is locked and goes to Kyrylo for full testing; after that only fixes for what he finds. After 17:00 no change to API shapes and no mobile app change. A new native module (anything in `apps/mobile` that needs `expo install` of a native package) needs Alex: it means rebuilding and re-cabling three phones.

**Progress** is kept in the pack, not in `specs.md` (a frozen export). The pull request that finishes an item ticks it in the pack's status list ("Where it stands" in `packs/<idea>/companion.md`) and names the test that proves it. One that changes a route updates its row in `packs/<idea>/routes.md`.

**Decisions** that constrain someone else or reverse a direction get one short file each in `docs/decisions/` (its README has the format). Not every choice: details go in the code. Check the titles there when your work touches someone else's.

## Commands

```
npm install                 # once; also turns on the git pre-commit guard
cp .env.example .env        # then fill it in (a person, not an agent)
npm run dev:web             # API + pages on http://localhost:3000
npm run dev:mobile          # Metro for the development build on the phone (add -- --tunnel off home Wi-Fi)
npm run typecheck && npm test
npm run db:migrate | db:seed | db:reset
npm run bootstrap -- --dry-run
npm run doctor               # is this machine ready? add -- --full to run the type check and tests too
```

Tests that need Postgres read `TEST_DATABASE_URL` and are skipped without it. CI provides one.

## Layout

| Path | What |
| --- | --- |
| `apps/mobile` | Expo SDK 58 app, Expo Router in `src/app`. Use `npx expo install <pkg>`; check versioned docs at docs.expo.dev/versions/v58.0.0, not memory |
| `apps/web` | Next.js 16: `app/api/*` routes, `/screen` (big screen, 1280×720), `/desk`, `/` landing, `/api/health` |
| `packages/shared` | Zod schemas (the shared types), the typed client, `usePoll` (2 s) |
| `packages/core` | Pure functions: the clock (`now()`, wall clock, `DEMO_NOW`), the model calls (text and images) and the stub provider. The real model is Claude on Amazon Bedrock through the hackathon gateway (`HACKATHON_AI_BASE_URL`, `HACKATHON_AI_KEY`; set up in `apps/web/src/server/model.ts`); deploys go to Qovery only |
| `db/` | `schema.sql`, migrate / seed / reset; plain Postgres via `DATABASE_URL` + `DB_SCHEMA` |
| `packs/<idea>/` | The idea: specs, seed, design notes. Base code never imports a pack by name |
| `.agents/skills/` | `setup`, `brief`, `decompose`, `scaffold` (Codex: `$brief`; Claude Code: `/brief`) |
| `docs/cards/` | Setup per person, first-hour card, phone install card |
| `docs/decisions/` | One file per decision, named by time. A file without a `Replaced by:` line still holds |

## Words and wording

Times are wall clock, `YYYY-MM-DDTHH:mm:ss`, no time zone, from `now()`. Every public surface carries the line "A hackathon prototype with made-up data. Not a product, not medical advice." Pack-specific wording rules are in the pack's README.
