---
name: brief
description: Turn a recorded brainstorm, a transcript or a one-paragraph idea into a one-page concept with numbered open questions, each with a recommended answer. Use at the start of a pivot or when a new idea must be pinned down fast. Not for writing specs (use decompose).
---

# brief: idea → one-page concept (target: 5 minutes)

**In:** a transcript file, notes, or a paragraph from the user. Also read, if present: `packs/<idea>/kickoff.md` (challenges, criteria, rules announced at the kickoff).
**Out:** `packs/<slug>/concept.md`, and nothing else. `<slug>` is a short neutral name for the idea (lowercase, hyphens).

## Steps

1. Read the input once. Don't ask questions before writing: put them in the questions section instead.
2. Write `concept.md` with exactly these sections, one page in total:
   - **The idea in one paragraph**: who it is for, the moment it helps, what they do with it, why now.
   - **The demo story**: one named fictional person, a day and time (a weekday, wall clock), 5 to 8 steps that a judge sees in 3 minutes on three iPhones and a big screen. Mark the wow moment.
   - **What the model does**: 1 to 3 AI functions, each mapped to a base call: `extract` (text in, checked JSON out), `rank` (candidates in, ordered list out) or `reply` (one guarded reply). Say what plain code checks around each one.
   - **What plain code does**: counts, rules, safety lines, anything that must never come from the model.
   - **Fit with the kickoff**: which challenge and criteria it answers, if `kickoff.md` exists; otherwise "kickoff not recorded".
   - **Risks**: at most three, the biggest first.
   - **Open questions**: numbered, at most eight. Each is one line, then `Recommended:` and the answer you would pick, in one line. Order them by how much the answer changes the build.
3. Wording for health ideas: say "recommended" and "the plan", never "prescribed", "therapy" or "treatment". Public screens carry "A hackathon prototype with made-up data. Not a product, not medical advice." Anything that looks serious tells the person to see a doctor, with a fixed sentence, never model text.
4. Stop. Print the open questions to the user and ask for answers in one round ("accept all recommendations" is a valid answer). Then hand over to `decompose`.

## Constraints to respect (the base is already built)

- Phone app: Expo on iPhone, with camera and QR scanning, microphone recording, on-device speech recognition, location while in use, step counting, calendar, photo and document pickers, haptics, clipboard, sharing, secure storage. **Nothing else native**: no push notifications, no Apple Health, no deep links from web addresses. A feature that needs more is out.
- Web: big-screen page (1280×720), desk page, landing page, API. Screens poll every 2 seconds; there are no background jobs.
- One Postgres, wall-clock times without time zones, no login (each phone picks a demo user).
- About 7 hours of building for four people. The concept must fit 3 or 4 specs for a pivot.
