# ChatSaathi mobile app (Android + iOS)

React Native app built with **Expo SDK 58** and **Expo Router**, for business owners and their team. It uses the same API as the web apps.

| Tab | What it does |
|---|---|
| Home | Today's messages, new leads, share handled by AI, chats waiting for the team, AI usage, recent conversations |
| Inbox | All conversations with search and filters (All / Needs team / AI / Closed); refreshes every 10 s while open |
| Conversation | WhatsApp-style chat with delivery ticks; reply; **Take over** / **Hand to AI**; close / reopen; 24-hour window notice |
| Leads | Stage filter with counts, change stage, **Call** and **WhatsApp** buttons |
| Assistant | Ask what a customer would ask and see the AI's answer, confidence and whether it would hand over |
| Account | Profile, change password, log out |

Knowledge uploads, AI settings, WhatsApp connection and billing stay in the web app.

## Run it

Needs Node 20+. Install once:

```powershell
cd mobile
npm install
```

Start the ChatSaathi backend (`scripts\dev-up.ps1` from the repo root), then:

```powershell
npx expo start
```

| Where | How | API address used |
|---|---|---|
| Your phone (Expo Go) | Install **Expo Go** from the Play Store / App Store, scan the QR code | Set `EXPO_PUBLIC_API_URL` (see below) |
| Android emulator | Press `a` | `http://10.0.2.2:18080` (automatic) |
| iOS simulator (Mac only) | Press `i` | `http://localhost:18080` (automatic) |
| Web browser (quick look) | Press `w` | same origin; needs the API proxied |

**Testing on a real phone:** the phone must reach the API. Either expose your local API over HTTPS with a tunnel (e.g. `cloudflared tunnel --url http://localhost:18080`), or use your deployed API. Put the address in `mobile/.env` (git-ignored, copy from `.env.example`) and restart Expo:

```
EXPO_PUBLIC_API_URL=https://api.yourbrand.in
```

Log in with a business account (for example the demo account in `.dev-login.txt`). Platform admin accounts cannot use the mobile app.

## How sign-in works

The app calls `POST /api/v1/auth/mobile/login`. The short-lived access token stays in memory; the refresh token is saved in the device's secure storage (iOS Keychain / Android Keystore via `expo-secure-store`) and rotated on every refresh through `/auth/mobile/refresh`. Logging out revokes it with `/auth/mobile/logout`. Changing the password signs out every other device.

## Checks

```powershell
npm run typecheck
npm run export:android
npm run export:web
```

`export:*` builds the JavaScript bundle exactly as a release build would, without needing a device.

## Publish to the Play Store and App Store

Builds are made in the cloud with Expo Application Services, so no Android Studio or Xcode is needed:

```powershell
npx eas-cli@latest login
npx eas-cli@latest build:configure
npx eas-cli@latest build --platform android
npx eas-cli@latest build --platform ios
npx eas-cli@latest submit --platform android
```

You need a Google Play developer account (one-time fee) and an Apple Developer Program membership (yearly fee). App IDs are set in `app.json`: `in.chatsaathi.app` for both stores; change them to your own domain before the first store build. Set `EXPO_PUBLIC_API_URL` to your HTTPS API for production builds.

## Next steps

- **Push notifications** when a conversation needs the team (`expo-notifications`, plus a backend job that sends to Expo's push service).
- App icon and splash screen with the ChatSaathi logo (`assets/`).
