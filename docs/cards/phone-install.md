# Phone install card

Builds happen on Alex's Mac (Xcode, free Apple account), installs go by cable. Two installs per phone: **Move Together Dev** (development, loads code from a laptop) and **Move Together** (demo, carries its own code, takes over-the-air updates). Rehearse on Alex's iPhone tonight and correct this card from what happened.

## Once, tonight (Alex)

1. Confirm the native capability list in `apps/mobile/app.config.ts` (camera + QR, microphone, speech recognition, location in use, steps, calendar, photo and document pickers, haptics, clipboard, sharing, secure storage). After the first build it is frozen.
2. In `.env`: `APPLE_TEAM_ID` (Xcode → Settings → Accounts → your Personal Team's ID).
3. Over-the-air updates need an Expo project: `cd apps/mobile && npx eas-cli@latest login && npx eas-cli@latest init`. Put the project id it prints into `.env` as `EAS_PROJECT_ID`. (Creates a free Expo project: Alex's call.)
4. Write the three measured times here: dev build ___ min · demo build ___ min · update to phone ___ min.

## Per phone

1. Cable the iPhone to Alex's Mac and unlock it. Tap **Trust** and enter the passcode.
2. If the phone asks, turn on Developer Mode (Settings → Privacy & Security). The phone restarts.
3. Install the development build: `npm run ios:dev -w @base/mobile` (pick the phone if asked).
4. Install the demo build: `npm run ios:demo -w @base/mobile`.
5. If an app won't open: Settings → General → VPN & Device Management → trust the developer. The phone must be online.
6. Open **Move Together** → Settings: read the build label. Press "Check for update now".
7. Open **Move Together Dev** while `npm run dev:mobile` runs on a laptop on the same hotspot (or `-- --tunnel`).

**If Xcode refuses the phone** ("maximum number of registered devices"): the phone's owner signs in with their own Apple ID in Xcode on Alex's Mac (they need the password and will get a two-factor code), and that phone gets the app under a different bundle identifier: set `BUNDLE_ID` in `app.config.ts` on a local, uncommitted change for that one build.

## At 17:00 (the pin)

1. `EXPO_PUBLIC_API_URL=https://<pinned host> npm run update:demo -w @base/mobile`
2. On each phone: open **Move Together**, "Check for update now", read the build label.
3. All three labels match, or the phone that differs gets a cable reinstall of the demo build.
4. Kyrylo runs the demo script on the phones against the hosted API.

Free-account installs expire after 7 days, which covers the weekend.
