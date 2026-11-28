# Lane card: screens (proposed: Kyrylo)

**Owns:** the phone screens, spec 6 (the club screen at `/projector` and its route `GET /api/projector/current`), the clinician page at `/clinician/[id]`, the fair-play page at `/fairplay`, and the look from `design-notes.md`. Also runs every lane's checks on the real phones at each sync.

**Starts from**

- Phone: `apps/mobile/src/app/home.tsx`, `sessions.tsx`, `confirm.tsx`, `check-in.tsx`, `together.tsx`, `checkup.tsx`, `profile.tsx`. The picker in `index.tsx` opens Home for a member. `src/lib/ui.tsx` holds the colours to replace, and `src/lib/move-together.ts` passes the last booking and check-in between screens.
- Web: `apps/web/app/projector/page.tsx`, `apps/web/app/clinician/[id]/page.tsx`, `apps/web/app/fairplay/page.tsx`.
- Every screen polls its route every 2 seconds and shows the fixture's fields plainly. The shells don't style anything yet.

**First check to make pass:** the demo path on two phones against the stubs. On Sophie's phone: Home, Sessions, Confirm, Check in (code `731904`), then "You showed up together". Marc's Home shows the card inviting Sophie. *Proven by:* two phones.

**Depends on:** nobody to start, because the stubs answer. The shapes in `packages/shared/src/move-together.ts` are the contract. Ask before changing one.

**Watch**

- No new native module. A QR on the web page needs a JavaScript library. On the phone, the scanner already exists (`scan.tsx`), so route a scanned `/c/<pattern>` link to check-in. `react-native-svg` is not in the app, so "Show my code" stays as text unless Alex rebuilds.
- The club screen shows names, the session, streaks and Berries, and nothing about health. A friend sees "Streak paused", never a reason.
- The landing page is cut. The QR's link for a phone without the app goes to the base `/` page (review note 10).
- Every surface shows "A hackathon prototype with made-up data. Not a product, not medical advice." After 17:00, no mobile app change.
