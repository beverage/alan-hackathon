---
name: decompose
description: Turn a one-page concept (packs/<idea>/concept.md) and the answers to its open questions into a demo script, one-page specs with acceptance checks, a "Shared data and routes" section and a scope table, in the team's spec format. Use after brief. Not for writing code (use scaffold).
---

# decompose: concept → specs (target: 10 minutes)

**In:** `packs/<slug>/concept.md` and the user's answers to its open questions (record them as decided).
**Out:** `packs/<slug>/specs.md` and `packs/<slug>/README.md`. No code.

The format is the team's. If another pack in `packs/` already has a `specs.md`, it is the worked example: imitate its shape, not its content.

## specs.md, in this order

1. **What these specs assume.** Two lists: *Decided* (by whom, when; include the answers just given) and *Proposed, not yet agreed*.
2. **Scope at a glance.** A table with four levels: *Must have*, *Nice to have*, *Stretch*, *Pitch only*.
3. **The demo script.** Numbered steps, each with who does it, on which device (phone A/B/C, big screen, desk page) and what the audience sees. Under 3 minutes. Mark the wow moment.
4. **Shared data and routes.** Three tables, the names everyone builds against:
   - *AI functions*: name, base call (`extract` / `rank` / `reply`), what it returns, what plain code checks.
   - *Records*: name, what it holds. Use plain lowercase names; they become tables and Zod schemas.
   - *Routes*: `METHOD /api/...`, used by which screen. Every screen polls its route every 2 seconds.
   Add a line: "Checks, counts and safety rules are plain code and never pass through the model."
5. **The specs.** For a pivot, **3 or 4 specs that cover the bare demo path**, no more. Otherwise up to 7. Each spec:
   - `## Spec N: <name>`
   - **Goal.** Two or three sentences.
   - **Suggested owner:** one lane (see below), "(proposed)".
   - **Acceptance checks.** Three to eight, numbered. Each ends with `*Proven by:*` and the test or run that proves it (a unit test with a stubbed provider, a route test, a run on the phone, step N of the demo script).
   - **Interfaces.** The AI functions, routes and records it touches.
   - **Out of scope.**
   - **Open.** Questions still unanswered, each with a proposed answer.
6. **Still open before these are final.** A short list.

## Lanes (one owner per spec)

| Lane | Who | Owns |
| --- | --- | --- |
| Backend, glue, deploy, phones | Alex | routes, database, deploy, native builds |
| AI functions and the pitch | Hlib | the `extract`/`rank`/`reply` instances, prompts, fixtures; stops building at 16:00 |
| Front end and acceptance testing | Kyrylo | phone screens, web pages, running the demo script on real phones |
| Server side | Sundar | routes and server logic shared with Alex (works in Codex) |

## README.md

The idea in one paragraph, the demo story's person and time, the wording rules (from the concept), and a table of the pack's files.

Then stop and tell the user: "Read the demo script; next is `scaffold`."
