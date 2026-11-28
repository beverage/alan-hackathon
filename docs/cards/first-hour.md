# First-hour card (Saturday 9:00 to 11:00)

Qovery is mandatory, and the model is Claude on Amazon Bedrock through the hackathon gateway. We take all three Qovery challenges (see below). Alex runs the left column alone; the other three adapt the plan to the kickoff meanwhile. Times are targets.

## 9:00, Alex: the repo, then the team space

1. **The repo goes on GitHub first** (it stays local until now), so the other three can clone while you do the rest. On `main`, check that nothing private is tracked: `git ls-files HANDOFF.md docs/handoff` prints nothing, `git ls-files packs` prints only `packs/README.md`, and `npm run guard` passes. Then:
   ```
   gh config set git_protocol https -h github.com   # venue Wi-Fi can block SSH to GitHub
   gh repo create <owner>/<name> --public --source . --remote origin --push
   gh api -X PUT repos/<owner>/<name>/collaborators/<their GitHub username>   # once per teammate
   ```
   Post the address in the team chat. The others follow part 2 of `setup.md`. CI runs for the first time on this push.
2. The two who haven't joined the team space yet do it now, with the team password. The Qovery invite arrives by email, and the team's AI key appears in the team space (hackathon2026.qovery.com).
3. From the team space, note: the gateway address and the team's AI key (`HACKATHON_AI_BASE_URL`, `HACKATHON_AI_KEY`), the model names (`claude-sonnet` is the default), and the team's Qovery project.
4. In the Qovery project (the Challenge 01 prompt does this): one application from the GitHub repo, **Dockerfile** at the repo root, port **3000**, health check `/api/health`, and a Postgres database there, or `DATABASE_URL` pointing at the Supabase project. The container creates its tables, and the demo data if the database is empty, at every start.
5. Phones: cable Hlib's or Kyrylo's iPhone first (see `phone-install.md`).

## 10:00, Alex: bootstrap (idea-free, doesn't wait for the call)

1. Laptop on the phone hotspot if the venue network is slow.
2. `.env` holds the real values: `DATABASE_URL` (pooled), `DB_SCHEMA=app`, `HACKATHON_AI_BASE_URL`, `HACKATHON_AI_KEY`, `APP_URL` = the Qovery address. Keep `MODEL_PROVIDER=stub` locally.
3. On the Qovery service: `DATABASE_URL` (unless Qovery's own database fills it), `DB_SCHEMA=app`, `HACKATHON_AI_BASE_URL` and `HACKATHON_AI_KEY` (the key as a secret), and **no** `MODEL_PROVIDER`, so the server uses the gateway. Never in the chat.
4. Run it:
   ```
   npm run bootstrap -- --url https://<qovery address> --live
   ```
   It pushes, checks CI, sets up the database (add `--skip-db` if it isn't reachable from the laptop: the container does it anyway), deploys, smoke-tests health, the working slice and one real call through the gateway, and prints the addresses. `/api/health` should name the model `gateway:claude-sonnet`.
5. Post the addresses in the team chat. Open `/screen` on a laptop.
6. Point the demo phones at the hosted API: `EXPO_PUBLIC_API_URL=https://<host> npm run update:demo -w @base/mobile`, then "Check for update now" on each phone.

## 10:00 to 10:10, Hlib and Kyrylo (Sundar joins): the call

Check the idea against the challenges and criteria. One person writes them into `packs/<idea>/kickoff.md`, including what Thryve presents. At 10:10: **stay, adapt or pivot.** Pivot only if challenges are mandatory and none fits, or Alan already has this.

## Stay or adapt (the current idea)

| Time | What |
| --- | --- |
| 10:10 | Alex pushes the idea's pack, `packs/<idea>/`. Until now it is listed in `.git/info/exclude`, so delete its line there first, then `git add packs/<idea> && git commit -m "Add the <idea> pack" && git push` (HANDOFF.md and docs/handoff/ stay local unless Alex decides otherwise) |
| 10:10 to 10:25 | `scaffold` on `packs/<idea>/specs.md` (Alex's agent), adapting at most one spec |
| 10:25 | PR merged, CI green, deploy. Phones: "Check for update now" |
| 10:30 | **Fan out** with the lane cards in `packs/<idea>/cards/` |

## Pivot

| Time | What |
| --- | --- |
| 10:10 to 10:25 | Recorded brainstorm, 15 minutes, the current idea as the default to beat. Save the transcript to `packs/<slug>/brainstorm.md` |
| 10:25 | `brief` → `concept.md`, then one round of questions, "accept all recommendations" allowed |
| 10:35 to 10:50 | `decompose` → `specs.md`; `scaffold` → stubs and cards. The team reads the demo script meanwhile |
| 10:50 to 11:00 | Lanes picked, PR merged, deployed |
| 11:00 | **Fan out** onto a base that has been live since 10:30 |

## Before the fan-out: everyone runs it, and `main` takes only pull requests

Each person has run `npm run doctor -- --full` in their clone and opened the deployed app, on their phone if they have the app. Anyone who can't by then takes a lane that needs no build: the pitch and the demo script, acceptance runs on the deployed address and the phones, or the data.

Alex pushes straight to `main` while working alone. His last step before the fan-out is the rule on `main`. From then on GitHub refuses direct pushes to `main` from everyone, Alex included. A pull request merges once CI's `check` job passes, with no approval needed. From the repo root:
```
gh api -X POST repos/<owner>/<name>/rulesets --input .github/rulesets/main.json
gh api repos/<owner>/<name>/rules/branches/main --jq '.[].type'   # deletion, non_fast_forward, pull_request, required_status_checks
```
If CI itself breaks and nothing can merge, turn the rule off while it's fixed, then back on:
```
id=$(gh api repos/<owner>/<name>/rulesets --jq '.[] | select(.name=="main") | .id')
gh api -X PUT repos/<owner>/<name>/rulesets/$id -f enforcement=disabled   # back on: -f enforcement=active
```

## The three Qovery challenges (we take all three)

On top of the main competition. Each is a prompt from the hackathon page or the team space, pasted into an agent that has the Qovery skill. Submit the proof links from the team space **before 18:00**. When several teams complete one, the winner is drawn at random.

| Challenge | Checked by | Our part |
| --- | --- | --- |
| 01 Live on Qovery | A successful deployment in the team's project, and the URL answering at 18:00 | The 10:00 bootstrap. Keep production deployed and healthy through 18:00 |
| 02 Claude in production | Requests from the running app showing on the gateway; shown in the demo | `HACKATHON_AI_*` on the service and no `MODEL_PROVIDER`. One AI feature in the demo goes through it. `MODEL_PROVIDER=bedrock` bypasses the gateway and doesn't count |
| 03 Ship like a team | A preview environment from a pull request | Preview environments are on in Qovery (environment `production`, service `web`): any PR against `main` gets its own URL. A preview's Qovery database is an empty copy, set up by the container at start. If the app uses Supabase instead, every preview shares the production database: keep table changes additive |

## The Thryve dataset

One year of synthetic wearable data for 1,000 users (steps, sleep, heart rate, VO2max). The download link and its password are in the organisers' email of 27 Nov. It must not be shared or published, and is deleted after the event. Keep it in `data/` (gitignored, kept out of the image, and refused by the commit guard), and load what the demo needs into Postgres from a laptop with a seed script. The file itself never goes into git or the container.

## If something fails

- **Qovery deploy fails:** ask Romaric or Morgan (Qovery) on site straight away. Meanwhile the team works against Alex's local server through the hotspot. There is no other host to fall back to.
- **Database unreachable:** check it's the pooled string (port 6543 on Supabase). The deploy logs show the container's `setup` line; `npm run db:migrate` by hand from a laptop if the database is reachable.
- **Gateway fails:** `/api/health/model` names the reason (key, address, model name). Set `MODEL_PROVIDER=stub` on the service until it's fixed; every call has a fallback.
- **Budget:** $150 of Claude for the whole team, shared by the app and any Claude Code session that uses the team key. Code with your own subscriptions, and keep the team key for the app.
- **Push refused by the guard:** it names the file and what it found. Remove the secret; never bypass with `--no-verify`.
