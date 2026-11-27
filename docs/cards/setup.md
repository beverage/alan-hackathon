# Setup: from clone to working, in 10 minutes

For all four of us, on Saturday after 10:30 (11:00 if we pivot). Alex has already deployed the base and posted the addresses.

## 1. Everyone

```
node -v                      # 22.18 or newer (brew install node@22 if not)
git clone <repo address from the team chat> hack && cd hack
npm install                  # about a minute; also turns on the pre-commit guard
cp .env.example .env
```

Fill `.env` with the values Alex hands over **in person (AirDrop), never in the chat**. Locally, keep `MODEL_PROVIDER=stub`; the team's AI key (`HACKATHON_AI_KEY`) is shared by the app and costs the team's $150, so remove that line only when you test a real model call. Then set your own `DB_SCHEMA` so your data doesn't collide with anyone's, and build it:

```
DB_SCHEMA=<your first name>   # in .env, lowercase
npm run db:reset              # your own schema: tables + demo users
npm run dev:web               # http://localhost:3000/api/health says "ok": true
npm run typecheck && npm test # both pass before you change anything
```

Front end only? You can skip the database and point pages and the phone at the deployed API instead.

## 2. Work on a branch, one agent session per worktree

```
git switch -c <task>                               # your first task, in your clone
git worktree add ../4kthisrepo-<task2> -b <task2>       # a second agent session in parallel, next to your clone
cd ../4kthisrepo-<task2> && npm install && cp ../4kthisrepo/.env .env   # ../4kthisrepo = your main clone
```

The guard hooks refuse edits on `main`, a second agent session in the same checkout, `.env` writes, and anything that looks like a key. When done: `git push -u origin HEAD`, `gh pr create --fill`, merge when CI is green. Pull `main` often.

## 3. Your agent

Code with your own subscription. The team's AI key also works in Claude Code, but every token comes out of the team's $150 for the app.

**Claude Code** (Alex, Hlib, Kyrylo): run `claude` in your clone or worktree and accept the trust prompt. Then check:
- `/plugin` lists **ponytail**. If it says "enabled in project settings but isn't installed": `claude plugin install ponytail@ponytail --scope project`.
- `/ponytail` answers with its level. Front-end sessions may prefer `/ponytail lite`.
- Typing `/` shows `brief`, `decompose`, `scaffold`.

**Codex** (Sundar): run `codex` in your clone and trust the project. Then:
- `/hooks`: trust the repo's guard hooks (`.codex/hooks.json`).
- The skills are `$brief`, `$decompose`, `$scaffold` (from `.agents/skills`).
- Ponytail, once on your machine: `codex plugin marketplace add DietrichGebert/ponytail`, `codex plugin add ponytail@ponytail`, trust its two hooks in `/hooks`, start a new thread.

Both read `AGENTS.md` first. Point your agent at your lane card in `packs/<idea>/cards/`.

## 4. The Thryve data

If you work with the wearable dataset, keep it in `data/` in your clone (gitignored, refused by the commit guard). Never commit it, upload it or paste it anywhere: the organisers allow it for the hackathon only, and it is deleted afterwards.

## 5. The phone (iPhone owners)

Alex installs both builds by cable (see `phone-install.md`). The **demo** install talks to the deployed API. The **development** install loads code from a laptop: run `npm run dev:mobile` and open it on the phone. Off home Wi-Fi, use a phone hotspot or `npm run dev:mobile -- --tunnel`, then set the address in the app's Settings → API address.
