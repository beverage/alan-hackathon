# Packs

One folder per idea: `packs/<idea>/` holds what is specific to it, so the base stays idea-free and a pivot leaves nothing misnamed.

| File | What |
| --- | --- |
| `README.md` | The idea in one paragraph, its wording rules, its documents |
| `specs.md` | The specs, in the format the `decompose` skill writes (see `.agents/skills/decompose/SKILL.md`) |
| `schema.sql` | Its tables, applied after `db/schema.sql`; every statement safe to run twice |
| `seed.ts` | Exports `seed(sql)`: its demo data |
| `fixtures/` | Recorded or hand-written answers for stubs and tests |

Plug a pack in through `pack.config.ts` at the repo root, the one registration point. Feature code goes in `apps/` and `packages/` like any other code, following the working slice (see `AGENTS.md`, rule 5).
