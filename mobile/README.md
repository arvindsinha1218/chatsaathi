# ChatSaathi mobile app (React Native, no Expo)

A plain React Native app (React Native CLI 0.88, `android/` and `ios/` projects included) for business owners and their team:

- **Sign up:** create a business with a 14-day free trial (optional referral code).
- **Home:** today's numbers, a 14-day activity chart, the set-up checklist and trial reminders.
- **Inbox:** read conversations, reply, take over from the AI or hand back.
- **Leads:** change stage, call or WhatsApp the customer, add a lead, export CSV.
- **Knowledge base:** add FAQs, text and files; preview, reindex and delete sources.
- **More:** WhatsApp numbers (Connect with Facebook in an in-app browser sheet, signed in automatically with a single-use link, or connect manually), Business & AI settings, plans and usage, Refer & earn (share your link, see rewards).
- **Assistant:** ask the AI a question and see the answer and sources.
- **Account:** notifications on/off, change password, log out.

It uses the same API as the web apps.

| Piece | Library |
|---|---|
| Navigation | React Navigation (native stack + bottom tabs) |
| Secure storage | react-native-keychain (Android Keystore / iOS Keychain) |
| Push notifications | Firebase Cloud Messaging (`@react-native-firebase/messaging`) |
| Icons | `@react-native-vector-icons/ionicons` |

## What you need

- Node.js 22.11 or newer
- JDK 17 (`JAVA_HOME` pointing at it)
- Android Studio with the Android SDK (`ANDROID_HOME` set)
- An Android phone with **USB debugging** on (Settings → About phone → tap *Build number* 7 times → Developer options → USB debugging), or an emulator

## Run on your Android phone (development)

1. Start the ChatSaathi backend from the repo root: `scripts\dev-up.ps1`.
2. Connect the phone by USB and accept the "Allow USB debugging" prompt. `adb devices` should list it.
3. From `mobile/`:
   ```powershell
   npm install
   powershell -ExecutionPolicy Bypass -File scripts\android-dev.ps1
   ```
   The script runs `adb reverse` for ports 18080 (API), 18081 (web app) and 8081 (Metro), starts Metro and installs the debug app. Code changes reload on the phone instantly.
4. Log in with a business account (for example the demo account in `.dev-login.txt`). Platform admin accounts cannot use the mobile app.

`adb reverse` makes `http://localhost:18080` on the phone reach the API on your PC, so no IP address setup is needed. Run it again whenever you reconnect the phone.

## Build an APK to install without Metro

```powershell
cd android
.\gradlew.bat assembleRelease
```

The APK is at `android/app/build/outputs/apk/release/app-release.apk`. Install it with `adb install -r app\build\outputs\apk\release\app-release.apk`, or copy it to the phone and open it (allow "Install unknown apps" when asked).

The release build talks to the API set in [src/config.ts](src/config.ts):

- **Default** (`http://localhost:18080`): works while the phone is connected by USB with `adb reverse tcp:18080 tcp:18080` active.
- **Real deployment:** set `API_URL` to your HTTPS API (for example `https://api.yourbrand.in`) before building. Plain `http://` is allowed only for localhost and the emulator (`android/app/src/main/res/xml/network_security_config.xml`).

### Signing for the Play Store

Without a keystore, release builds are signed with the debug key: fine for sideloading, not for the Play Store. To use your own key:

1. Create a keystore once and keep it safe (losing it means you cannot update the app):
   ```powershell
   keytool -genkeypair -v -keystore android/app/chatsaathi-release.keystore -alias chatsaathi -keyalg RSA -keysize 2048 -validity 10000
   ```
2. Create `android/keystore.properties` (git-ignored):
   ```
   storeFile=chatsaathi-release.keystore
   storePassword=...
   keyAlias=chatsaathi
   keyPassword=...
   ```
3. Build the Play Store bundle: `.\gradlew.bat bundleRelease` (output in `android/app/build/outputs/bundle/release/`).

## Push notifications

The team's phones are notified when:

- a customer messages and the AI will not answer (a person has taken over, AI is off, or it is a photo, voice note or document),
- the AI hands a conversation over to the team,
- a new lead is captured.

Tapping a notification opens that conversation (or the Leads tab). While the app is open, a banner appears at the top instead. Each person can switch notifications off under **Account → Notifications**. Logging out removes the phone.

How it works: after sign-in the app asks for notification permission (Android 13+), gets its FCM token and registers it with `POST /api/v1/devices/push`. The backend sends through the FCM HTTP v1 API. Tokens FCM reports as unregistered are switched off automatically.

### One-time Firebase setup

1. Create a project at [console.firebase.google.com](https://console.firebase.google.com) (free).
2. **App side:**
   1. Add an Android app with package name `in.chatsaathi.app`.
   2. Download `google-services.json` into `mobile/android/app/` (git-ignored).
   3. Rebuild the app.

   Without this file the app still builds and runs; Account → Notifications explains that push is not set up.
3. **Server side:**
   1. Go to Project settings → Service accounts → **Generate new private key**.
   2. Set `FCM_CREDENTIALS` in `.env.dev` (or `.env` in production) to one of:
      - the JSON on one line,
      - base64 of the JSON,
      - the key file's path inside the backend container.
   3. Restart the backend. The log shows `Push notifications: Firebase project <id>`.
4. **iOS (later, needs a Mac):**
   1. Add an iOS app in Firebase with bundle ID `in.chatsaathi.app` and put `GoogleService-Info.plist` in `ios/ChatSaathi/`.
   2. Upload an APNs key in Firebase (Project settings → Cloud Messaging).
   3. Run `cd ios && pod install`.

Launcher icons, the status-bar notification icon (`ic_notification`) and splash images are generated by:

```powershell
python scripts/generate-icons.py assets android/app/src/main/res
```

## Web links the app opens

`src/config.ts` has an `APP_TARGET` switch: `'local'` (this PC, for development and test APKs) or `'production'` (your HTTPS API and web app; fill in the addresses). `gradlew bundleRelease`, the Play Store build, refuses to run while it is `'local'`. `WEB_APP_URL` is the customer web app. The app opens it for Connect with Facebook (Facebook does not allow its login inside apps) and uses it for referral links (`/register?ref=CODE`). Set it to the public web address before a release build, or shared referral links will point at `localhost`.

The app shows plans and usage but does not sell or change plans, so Google Play Billing is not needed. If you ever add in-app purchase of plans, Google Play and the App Store require their own billing (or, in India, Google's user choice billing).

## Google Play requirements already in the app

- **Account deletion:** More → My account → Delete account (password required), and the public page `WEB_APP_URL/delete-account` for the Play Console form.
- **Privacy policy:** linked from sign-up and My account; the URL for the Play Console is `WEB_APP_URL/privacy`.
- **AI-generated content:** every AI reply in a conversation and in Test your assistant has a Report link; reports appear in the admin panel under Reported AI replies.
- **Permissions:** only internet and notifications.

## How sign-in works

The app calls `POST /api/v1/auth/mobile/login` (or `/auth/mobile/register` to sign up). The short-lived access token stays in memory. The refresh token is saved in the Android Keystore / iOS Keychain and rotated on every refresh through `/auth/mobile/refresh`. Logging out revokes it with `/auth/mobile/logout`. Changing the password signs out every other device.

## Checks

```powershell
npx tsc --noEmit
cd android; .\gradlew.bat assembleDebug
```

## Project layout

| Path | Contents |
|---|---|
| `App.tsx` | navigation, sign-in gate, notification taps |
| `src/screens/` | one file per screen |
| `src/lib/` | API client, auth, storage, push, theme, formatting |
| `src/config.ts` | API address |
| `android/`, `ios/` | native projects (edit these directly; there is no prebuild step) |
