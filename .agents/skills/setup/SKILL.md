---
name: setup
description: Get a person's machine from a fresh clone to ready for the hackathon: tools, install, Qovery, the coding agent's hooks and skills, then prove it. Use when someone is new to this repo, asks to be set up or onboarded, or when `npm run doctor` reports anything to do. Not for deploying (that is the first-hour card).
---

# setup: fresh clone → ready (target: 15 minutes)

**In:** a clone of this repo, and the person at the keyboard.
**Out:** `npm run doctor -- --full` with no `todo` line, and a three-line report. No file in the repo changes.

## Steps

1. Run `npm run doctor`. If it cannot start, check `node -v` (22.18 or newer) and run `npm install`, then try again.
2. Take the first `todo` line. Say in one sentence what it is for, then run the fix printed under it, or ask the person to when it is theirs (see below). Run `npm run doctor` again. Repeat until no `todo` is left.
3. Leave `wait` lines alone and say when they open: the GitHub repo, the team's Qovery project, the team's AI key and the data access on Saturday at 9:00, and the `.env` values when Alex hands them over in person after he has deployed. Signing in to GitHub and Qovery is not a `wait`: it works any time.
4. Read the `note` lines to the person. They are theirs to do or to confirm.
5. Check the agent itself, which the script cannot see:
   - **Claude Code:** `/plugin` lists **ponytail**, and typing `/` shows `setup`, `brief`, `decompose`, `scaffold`. The first session in a new clone says ponytail is "enabled in project settings but isn't installed". That is expected: `claude plugin install ponytail@ponytail --scope project`. If a later worktree says the same, run it there too.
   - **Codex:** `/hooks` shows the repo's guard hooks as trusted, and `$brief` is listed.
6. Finish with `npm run doctor -- --full`. Report three lines: what is ready, what waits for Saturday 9:00, and what the person still has to do. Then point them to `docs/cards/setup.md` for branches and worktrees.

## What only the person does

- **Their hackathon account:** sign up at hackathon2026.qovery.com with the email they used on Luma, then join the team with the team password, which they already have. The same account is their Qovery login.
- **`qovery auth` and `gh auth login`:** each opens a browser. Both work any time. In `gh auth login`, they choose HTTPS: venue Wi-Fi can block SSH to GitHub.
- **Their gear:** if the doctor notes less than 16 GB, or they can't run the app on their iPhone (iOS 16.4 or newer), they tell Alex. They get a lane that needs no build.
- **`qovery context set`:** after the Qovery invite arrives on Saturday at 9:00, they pick the team's project.
- **`.env`:** `cp .env.example .env`, then fill it in. Agents don't write `.env`, and the guard refuses it.
- **Trust prompts:** trusting this project in Claude Code, and the guard hooks in Codex (`/hooks`).
- **Anything that asks for a password,** such as Homebrew or an installer that needs sudo.

## Rules

- Never ask for a secret, print one, or put one in a command. If the person pastes one into the chat, tell them it needs replacing and to see Alex.
- Install the Qovery skill with the plain command the doctor prints. Do not add `--project`: it would write Qovery's skills into this repo's tracked `.agents/skills`.
- Setup only: no deploy, no `qovery` command that changes anything, no push, no new cloud resource.
- Don't change files in the repo to make a check pass. If a check looks wrong, say so and stop.
- iPhone owners: the app is installed by cable from Alex's Mac on Saturday at 9:00 (`docs/cards/phone-install.md`). There is nothing to do before then.
