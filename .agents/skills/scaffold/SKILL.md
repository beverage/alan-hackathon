---
name: scaffold
description: Turn the "Shared data and routes" section of packs/<idea>/specs.md into code stubs on the base - Zod schemas, tables, a seed skeleton, fixtures, stub routes that return fixtures, client methods, phone and web screen shells - plus one card per lane. Use after decompose, before the team fans out.
---

# scaffold: shared data and routes → stubs everyone builds on (target: 10 minutes)

**In:** `packs/<slug>/specs.md` (its "Shared data and routes" and the demo script).
**Out:** stubs that build and show screen shells against fixtures, registered through `pack.config.ts`, and `packs/<slug>/cards/<lane>.md`.

Copy the working slice (`apps/web/src/server/notes.ts`, `apps/web/app/api/notes/route.ts`, `apps/mobile/src/app/notes/index.tsx`). Don't invent new patterns, packages or native modules.

## Steps

1. **Schemas** → `packages/shared/src/<slug>.ts`: one Zod schema per record and per request body, plus the output shape of each AI function. Export it from `packages/shared/src/index.ts`. Wall-clock times are strings `YYYY-MM-DDTHH:mm:ss`.
2. **Tables** → `packs/<slug>/schema.sql`: one table per record, `create table if not exists`, text ids, every statement safe to run twice. Add the path to `pack.schema` in `pack.config.ts`, and set `pack.name` and `pack.dir`.
3. **Fixtures** → `packs/<slug>/fixtures/<route-or-function>.json`: one realistic example per route response and per AI function output, matching the demo story. They must parse with the schemas.
4. **Seed skeleton** → `packs/<slug>/seed.ts` exporting `async function seed(sql)`, inserting the demo story's people and records (from the fixtures where possible). Set `pack.seed` in `pack.config.ts`. Demo users go into the base `app_user` table so the phone's picker shows them.
5. **Stub routes** → one `apps/web/app/api/.../route.ts` per route in the table. Each validates its input with the schema and returns its fixture through `ok(schema, data)`. Import fixtures as `import x from "@packs/<slug>/fixtures/<file>.json" with { type: "json" };`. Dynamic segments: `app/api/members/[id]/…/route.ts` with `(req, ctx: { params: Promise<{ id: string }> })`. Mark each with `// STUB: returns fixtures/<file>.json — owner: <lane>`.
6. **Client** → one method per route in `packages/shared/src/client.ts`, response checked by its schema.
7. **AI function stubs** → `apps/web/src/server/<slug>-ai.ts`: one function per AI function, calling `extract`, `rank` or `reply` from `@base/core` with the guard named in the spec. At the top of the file, `addStubAnswers({ "<slug>.<function>": <fixture as a string> })` registers the fixture by task name, so it works with `MODEL_PROVIDER=stub`. Don't edit `apps/web/src/server/model.ts`.
8. **Screen shells** → phone: `apps/mobile/src/app/<screen>.tsx` per phone screen in the demo script, each polling its route with `usePoll` and rendering the fixture's fields plainly with the `ui.tsx` blocks; link them from `apps/mobile/src/app/index.tsx`. Web: `apps/web/app/<page>/page.tsx` for big-screen and desk pages. Shells show data; they don't style it.
9. **Cards** → `packs/<slug>/cards/<lane>.md`, one per lane: the specs it owns, the files it starts from, the first check to make pass, and who it depends on.
10. **Check, and report each as passed / not run:**
    - `npm run typecheck && npm test`
    - `npm run db:reset` against the local or dev database
    - `npm run dev:web`, then each stub route answers with its fixture
    - `cd apps/mobile && npx expo export -p ios --output-dir /tmp/export` (the phone bundle builds)

Write the measured time of the whole scaffold at the end of `packs/<slug>/README.md`.

## Never

- Add a native module or an `expo install` of a native package (needs a rebuild and re-cabling three phones).
- Import a pack by name from base code (only `pack.config.ts` points at it).
- Put a key, a password or real personal data anywhere.
