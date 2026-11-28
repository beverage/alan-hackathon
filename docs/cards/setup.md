# Setup: from clone to working

For all four of us, in three parts: **tonight**, the tools and sign-ins (15 minutes, no repo and no secrets needed); **Saturday at 9:00**, the clone, as soon as Alex puts the repo on GitHub; and **after the deploy**, your `.env` and a first run (after 10:30, or 11:00 if we pivot).

The short way, from 9:00: clone, `npm install`, open your coding agent in the clone and say **"set me up"**. It uses the `setup` skill, which runs `npm run doctor` and works through whatever is left. The steps below are the same thing by hand.

## 1. Tonight: tools and sign-ins

The repo stays off GitHub until 9:00 on Saturday, so tonight is everything that doesn't need it. You need a coding agent (Claude Code or Codex) installed and signed in with your own subscription, and a GitHub account. The Qovery commands are the ones on the hackathon page, hackathon2026.qovery.com (on Windows, use WSL).

**Check your gear first:** macOS or Linux (on Windows, WSL), 16 GB of memory or more, and for iPhone owners, iOS 16.4 or newer (Settings → General → About). If anything falls short, tell Alex tonight: you get a lane that needs no build.

```
node -v                                                 # 22.18 or newer (brew install node@22 if not)
brew install gh && gh auth login                        # GitHub: the account Alex invites to the repo
curl -s https://get.qovery.com | bash                   # the Qovery CLI
curl -fsSL https://skill.qovery.com/install.sh | bash   # the Qovery skill for your coding agent
qovery auth                                             # opens a browser: the same login as the hackathon page
```

In `gh auth login`, choose **HTTPS** and let it set up git: venue Wi-Fi can block SSH to GitHub. Use the plain skill command, without `--project`: in a clone, that flag would write Qovery's skills into this repo's tracked skills folder.

Your hackathon account: sign up at hackathon2026.qovery.com with the email you used on Luma, and join our team with the team password. The same account is your Qovery login.

Check: `gh auth status` and `qovery auth status` both say you are signed in. Tell Alex your GitHub username, so he can invite you at 9:00.

## 2. Saturday 9:00: clone and check

Alex puts the repo on GitHub at 9:00 and invites you. Accept the invite (GitHub emails it, or see github.com/notifications), then:

```
git clone <repo address from the team chat> 4kthisrepo && cd 4kthisrepo
npm install                  # about a minute; also turns on the pre-commit guard
npm run doctor               # what is ready and what is left; run it again after each step
cp .env.example .env         # you, not your agent; then set DB_SCHEMA=<your first name>, lowercase, in it
qovery context set           # once the Qovery invite has arrived: pick the team's project
npm run doctor -- --full     # also runs the type check and the tests
```

Then open your agent in the clone and check it with section 5. **In Claude Code, the first session says ponytail "is enabled in project settings but isn't installed".** That is expected: run the install command it gives. If a later worktree says the same, run it there too.

The doctor's `DATABASE_URL` line stays open until Alex has deployed and handed over the `.env` values. That is expected.

## 3. After the deploy: `.env`, your own schema, a first run

Fill `.env` with the values Alex hands over **in person (AirDrop), never in the chat**. Locally, keep `MODEL_PROVIDER=stub`; the team's AI key (`HACKATHON_AI_KEY`) is shared by the app and costs the team's $150, so remove that line only when you test a real model call. Then build your own schema (the `DB_SCHEMA` from section 2, so your data doesn't collide with anyone's):

```
npm run db:reset              # your own schema: tables + demo users
npm run dev:web               # http://localhost:3000/api/health says "ok": true
npm run typecheck && npm test # both pass before you change anything
```

Front end only? You can skip the database and point pages and the phone at the deployed API instead.

## 4. Work on a branch, one agent session per worktree

```
git switch -c <task>                               # your first task, in your clone
git worktree add ../4kthisrepo-<task2> -b <task2>       # a second agent session in parallel, next to your clone
cd ../4kthisrepo-<task2> && npm install && cp ../4kthisrepo/.env .env   # ../4kthisrepo = your main clone
```

The guard hooks refuse edits on `main`, a second agent session in the same checkout, `.env` writes, and anything that looks like a key. When done: `git push -u origin HEAD`, `gh pr create --fill`, merge when CI is green. From the fan-out, GitHub refuses direct pushes to `main`, and a pull request merges only once CI's `check` job passes. Pull `main` often.

## 5. Your agent

Code with your own subscription. The team's AI key also works in Claude Code, but every token comes out of the team's $150 for the app.

**Claude Code** (Alex, Hlib, Kyrylo): run `claude` in your clone or worktree and accept the trust prompt. Then check:
- `/plugin` lists **ponytail**. If it says "enabled in project settings but isn't installed": `claude plugin install ponytail@ponytail --scope project`.
- `/ponytail` answers with its level. Front-end sessions may prefer `/ponytail lite`.
- Typing `/` shows `setup`, `brief`, `decompose`, `scaffold`.

**Codex** (Sundar): run `codex` in your clone and trust the project. Then:
- `/hooks`: trust the repo's guard hooks (`.codex/hooks.json`).
- The skills are `$setup`, `$brief`, `$decompose`, `$scaffold` (from `.agents/skills`).
- Ponytail, once on your machine: `codex plugin marketplace add DietrichGebert/ponytail`, `codex plugin add ponytail@ponytail`, trust its two hooks in `/hooks`, start a new thread.

Both read `AGENTS.md` first. Point your agent at your lane card in `packs/<idea>/cards/`.

## 6. The Thryve data

If you work with the wearable dataset, keep it in `data/` in your clone (gitignored, refused by the commit guard). Never commit it, upload it or paste it anywhere: the organisers allow it for the hackathon only, and it is deleted afterwards.

## 7. The phone (iPhone owners)

Alex installs both builds by cable (see `phone-install.md`). The **demo** install talks to the deployed API. The **development** install loads code from a laptop: run `npm run dev:mobile` and open it on the phone. Off home Wi-Fi, use a phone hotspot or `npm run dev:mobile -- --tunnel`, then set the address in the app's Settings → API address.
