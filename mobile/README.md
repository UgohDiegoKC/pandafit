# PandaFit mobile (iOS now, Android next)

Expo / React Native app for iPhone (Phase 1). The same code builds for Android in Phase 3.
It talks to the Next.js app in the repo root through the `/api/v1` JSON API (Bearer token auth).

## Run it on your iPhone (no Xcode needed)

1. Start the backend from the repo root, listening on your network:
   ```bash
   npm run setup            # once: creates the SQLite DB and the demo account
   npx next dev -H 0.0.0.0  # port 3000
   ```
2. Start the app:
   ```bash
   cd mobile
   npm install
   npx expo start
   ```
3. Install **Expo Go** from the App Store and scan the QR code. Phone and computer must be on the same Wi-Fi.
   In development the app calls port 3000 on the computer that served the bundle, so no config is needed.
   Sign in with `demo@pandafit.app` / `pandafit123`, or create an account.

To point at a deployed backend instead, set `EXPO_PUBLIC_API_URL=https://your-domain` in `mobile/.env.local`.

## Checks

```bash
npm run typecheck
npm test                                   # pure logic: logger state, schedule, units
npx expo export --platform web             # bundles every screen; CI runs this too
```

## Ship to TestFlight

Needs an Apple Developer account ($99/yr) and an Expo account.

```bash
npx eas-cli@latest login
npx eas-cli@latest build:configure         # creates eas.json, links the project
EXPO_PUBLIC_API_URL=https://your-domain npx eas-cli@latest build -p ios --profile production
npx eas-cli@latest submit -p ios
```

The bundle id is `app.pandafit.ios` in `app.json`. Change it to one you own before the first build.

## Layout

```
src/
  app/                 screens (Expo Router: every file is a route)
    (auth)/            sign-in, sign-up, forgot-password
    (tabs)/            Today, Plan, Progress, Profile
    onboarding/        5-step questionnaire, plan generation
    plan/day/[dayId]   one plan day
    workout/           logger (autosaves every change) and summary
  api/                 fetch client, endpoint list, response types
  auth/                session state; token kept in the iOS Keychain (expo-secure-store)
  components/          theme tokens (same as the web app) and UI primitives
  lib/                 pure helpers with node:test tests
```

## Not in Phase 1 yet

- Push notifications (APNs). Reminders still go out by email.
- Editing a plan day and swapping exercises (the API supports it: `PUT /api/v1/plan/days/:id`).
- Exercise illustrations, nutrition, coach check-in booking for Pro members.
- Apple Watch app (Phase 2): a SwiftUI watchOS target added to this project.
