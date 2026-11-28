# Lane card: screens (proposed: Kyrylo)

**Owns:** the phone screens and the toy (`companion.md`, section 9), spec 6 (the club screen at `/projector` and `GET /api/projector/current`), the clinician page (nice to have), the fair-play page, and the look from `design-notes.md`. Also runs every lane's checks on the real phones at each sync.

**Starts from**

- Phone: `apps/mobile/src/app/home.tsx` (a "Companion" button with a dot stands in for the toy), `companion.tsx` (the card, the choices, the 1 to 10 feeling, a few words), `memory.tsx`, `feed.tsx`, `sessions.tsx`, `confirm.tsx`, `check-in.tsx`, `together.tsx`, `profile.tsx` (sharing, nudges, incognito). The picker in `index.tsx` opens Home for a member.
- Web: `apps/web/app/projector/page.tsx`, `apps/web/app/clinician/[id]/page.tsx`, `apps/web/app/fairplay/page.tsx`.
- Every screen polls its route every 2 seconds and shows the fixture's fields plainly. The shells don't style anything yet.

**First check to make pass:** the demo's seven steps (`companion.md`, section 8) on two phones against the stubs. Move the clock with `POST /api/demo/clock {"now": "2026-12-02T13:45:00"}` and so on; the toy's dot appears at each step. *Proven by:* two phones.

**Depends on:** nobody to start, because the stubs answer. The shapes in `packages/shared/src/move-together.ts` are the contract. Ask before changing one.

**Watch**

- The toy is our own creature, never Alan's mascot. It shows a dot and never pops up on its own.
- No new native module. `expo-audio` (play a voice line) and `expo-speech-recognition` are in the build already; hold-to-talk is `record.tsx`.
- The doctor lines and the companion's limits are fixed sentences: show them as they come, in full.
- A friend sees "Streak paused", never a reason. Every surface shows "A hackathon prototype with made-up data. Not a product, not medical advice." At 15:30 the app is locked and you test it end to end on the phones; after that only fixes for what you find, and after 17:00 no mobile app change.
