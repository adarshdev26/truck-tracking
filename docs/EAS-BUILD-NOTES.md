# EAS Build Notes (Truck Tracking Demo)

Developer notes for building and running the Truck Tracking Demo mobile app with
**Expo Application Services (EAS)**. Beginner-friendly but technically accurate.

> Project context: `mobile/` is an **Expo SDK 58** app (`expo ~58.1.0`,
> `react-native 0.88.1`) using **Expo Router**, `expo-location`, and
> `expo-task-manager`. Milestone 2 added **native background GPS tracking**, which
> **cannot** be validated in Expo Go — see
> [Why Expo Go is not enough](#why-expo-go-is-not-enough-for-our-background-gps).

---

## 1. What is EAS?

**EAS (Expo Application Services)** is Expo's cloud platform for building, signing,
and submitting mobile apps. Instead of installing Xcode/Android Studio and managing
native toolchains locally, EAS can compile your app in the cloud and produce
installable binaries (`.apk` / `.aab` for Android, `.ipa` for iOS).

EAS has three main products:

| Product | What it does |
| --- | --- |
| **EAS Build** | Compiles native Android/iOS binaries in the cloud (or locally). |
| **EAS Submit** | Uploads a built binary to the App Store / Play Store. |
| **EAS Update** | Ships over-the-air (OTA) JavaScript/asset updates without a new build. |

For this milestone we only need **EAS Build** (plus a local alternative).

---

## 2. EAS CLI

The **EAS CLI** is the command-line tool that talks to EAS. You run it per project
with `npx` (or `bunx` in Bun projects) so you don't need a global install.

```bash
# Run EAS CLI without installing it globally
npx eas-cli@latest --version

# Common alternative if the project used Bun (bun.lock present)
bunx eas-cli@latest --version
```

Typical first-time commands:

```bash
# Create/see the build configuration file (eas.json)
npx eas-cli@latest build:configure

# List your builds and their status
npx eas-cli@latest build:list
```

> `eas.json` lives at the project root and defines **build profiles**. It is safe
> to commit. Do not confuse it with `app.json` (Expo config) — they serve different
> purposes.

---

## 3. Expo login

EAS builds are tied to your **Expo account**. Log in once per machine:

```bash
npx eas-cli@latest login
# enter your Expo account email + password when prompted

# Verify who you are logged in as
npx eas-cli@latest whoami

# Log out
npx eas-cli@latest logout
```

If you don't have an account, create one at <https://expo.dev/signup>. The account
must have access to the EAS **project** (the `slug` in `app.json`, here
`truck-tracking-demo`).

---

## 4. EAS Build

**EAS Build** turns your JS/TS + native config into an installable binary. Each
invocation produces a build identified by a **profile** (development, preview,
production).

```bash
# Build for Android using the "development" profile
npx eas-cli@latest build --profile development --platform android

# Build for iOS using the "production" profile
npx eas-cli@latest build --profile production --platform ios

# Build for both platforms
npx eas-cli@latest build --profile preview --platform all
```

When a build finishes you get a URL to install the binary on a device. You can also
trigger installs from the EAS dashboard at <https://expo.dev/accounts>.

---

## 5. Build profiles

Profiles live in `eas.json`. A typical three-profile setup:

```json
{
  "cli": {
    "version": ">= 12.0.0",
    "appVersionSource": "remote"
  },
  "build": {
    "development": {
      "developmentClient": true,
      "distribution": "internal",
      "android": { "buildType": "apk" },
      "ios": { "simulator": true }
    },
    "preview": {
      "distribution": "internal",
      "android": { "buildType": "apk" }
    },
    "production": {
      "autoIncrement": true
    }
  },
  "submit": {
    "production": {}
  }
}
```

| Profile | Purpose | Key traits |
| --- | --- | --- |
| **development** | Daily development & debugging | `developmentClient: true` (a *dev client* build, not Expo Go); `distribution: internal`; installs on your own device. |
| **preview** | Shareable test builds (QA, stakeholders) | Internal distribution, installable APK/IPA, no dev client. |
| **production** | Store-ready release | Signed for stores, `autoIncrement` bumps versions, submitted via EAS Submit. |

Notes:
- `developmentClient: true` produces a **development build** that can load JS from
  **Metro** and includes native modules not present in Expo Go.
- `distribution: internal` is for ad-hoc/own-device installs; `store` is for store
  submission.
- `android.buildType` can be `apk` (easy to sideload) or `app-bundle` (`.aab`, for
  Play Store).

---

## 6. Android Keystore (signing)

Android requires every installable build to be **signed with a keystore**. EAS can
manage this for you:

- On your first Android build, EAS prompts to **generate a new keystore** and stores
  it encrypted in your Expo account. You can reuse it for all future builds.
- You can also supply your **own** keystore (recommended for production if you
  already have one).

```bash
# Inspect / manage Android credentials
npx eas-cli@latest credentials --platform android
```

> Keep production keystores safe and backed up. Losing a keystore used for Play Store
> signing can make future updates impossible without Play App Signing reset. For
> production, prefer **Play App Signing** with an upload key managed by EAS.

---

## 7. Cloud builds vs local builds

| | Cloud build (default) | Local build |
| --- | --- | --- |
| Where it runs | Expo's servers | Your machine |
| Setup | Minimal (EAS CLI + login) | Xcode (iOS) / Android Studio + JDK (Android) |
| Speed | Queued, then fast; no local resources | Uses your hardware; no queue |
| Reproducibility | High (managed environment) | Depends on your machine |
| Command | `eas build ...` | `eas build --local ...` or `expo run:android/ios` |

```bash
# Cloud (default)
npx eas-cli@latest build --profile development --platform android

# Local build (requires local native toolchains)
npx eas-cli@latest build --profile development --platform android --local
```

Local development without EAS at all:

```bash
# Generates android/ and ios/ (Continuous Native Generation) and builds/installs
npx expo run:android
npx expo run:ios
```

---

## 8. Metro development server

**Metro** is React Native's JavaScript bundler. A **development build** does not
embed the JS bundle; it connects to Metro running on your computer and reloads JS
as you edit.

```bash
# Start Metro (dev server)
npx expo start

# Start Metro in dev-client mode (for development builds)
npx expo start --dev-client
```

- The dev build and Metro must be on the same network (or use a tunnel:
  `npx expo start --tunnel`).
- Metro serves the JS; **native changes require a new build** (Metro only updates JS
  and assets).
- For a release/preview build, JS is bundled into the binary and Metro is not needed.

---

## 9. Quick-reference command table

| Task | Command |
| --- | --- |
| Check EAS CLI version | `npx eas-cli@latest --version` |
| Log in to Expo | `npx eas-cli@latest login` |
| Show current user | `npx eas-cli@latest whoami` |
| Create/update `eas.json` | `npx eas-cli@latest build:configure` |
| Build Android (development) | `npx eas-cli@latest build --profile development --platform android` |
| Build iOS (development) | `npx eas-cli@latest build --profile development --platform ios` |
| Build preview (both) | `npx eas-cli@latest build --profile preview --platform all` |
| Build locally | `npx eas-cli@latest build --profile development --platform android --local` |
| List builds | `npx eas-cli@latest build:list` |
| Manage Android credentials | `npx eas-cli@latest credentials --platform android` |
| Submit to store | `npx eas-cli@latest submit --profile production --platform android` |
| Start Metro (dev client) | `npx expo start --dev-client` |
| Local run without EAS | `npx expo run:android` / `npx expo run:ios` |
| Type check | `npx tsc --noEmit` |
| Lint | `npx expo lint` |
| Diagnose project | `npx expo-doctor` |

---

## 10. Truck GPS project: Android development-build workflow

Our app uses **background GPS** (`expo-location` + `expo-task-manager`) and a
foreground service. That native code is **not** in Expo Go, so we must build a
**development client** and run it on a **physical Android device**.

```bash
# 0) One-time: install deps and log in to Expo
cd mobile
npm install
npx eas-cli@latest login

# 1) One-time: generate eas.json if it does not exist
npx eas-cli@latest build:configure

# 2) Build the Android development client in the cloud
npx eas-cli@latest build --profile development --platform android

#    (local alternative, needs Android Studio + JDK)
# npx eas-cli@latest build --profile development --platform android --local
#    (or, no EAS at all)
# npx expo run:android

# 3) Install the resulting APK on the physical phone (from the build URL,
#    or `adb install <file>.apk`)

# 4) Start Metro so the dev client can load JS
npx expo start --dev-client

# 5) Open the app on the phone, tap "Start Tracking", grant foreground
#    location, then choose "Allow all the time" for background location.
```

> The `development` profile sets `developmentClient: true`, which is what produces
> a build capable of using Task Manager background execution and the location
> foreground service.

---

## 11. Why Expo Go is not enough for our background GPS

**Expo Go** is a pre-built app that only contains a fixed set of native modules.
Our background tracking relies on capabilities Expo Go does not provide:

- `expo-task-manager` background execution is **not available on Android** in Expo Go,
  and background execution is **not supported on iOS** in Expo Go.
- The **Android location foreground service** and **background location
  permission** flow require our own signed build with the native config applied.
- iOS **background location** (`UIBackgroundModes: location`) is only present in a
  real build, never in Expo Go.

Therefore Milestone 1 (foreground GPS) could be tested in Expo Go, but **Milestone 2
(background GPS) requires a development build** on a physical device.

---

## 12. A successful build does NOT prove background GPS works

Passing `tsc`, `expo lint`, `expo-doctor`, a green EAS build, or a successful
`expo export` only proves the code **compiles, bundles, and configures** correctly.
It does **not** prove that:

- the OS actually delivers location updates while the app is minimized, the screen is
  locked, or another app is in the foreground;
- the foreground-service notification appears and persists;
- the background task survives OEM battery optimizations;
- permissions were granted as “Allow all the time.”

**Background GPS must be validated on a physical device** by minimizing/locking the
phone, moving a few meters, returning to the app, and confirming the **Last update**
timestamp and coordinates advanced. See the workflow in
[section 10](#10-truck-gps-project-android-development-build-workflow).

---

## 13. Known limitations (recap)

- No tracking after the user **force-stops** the app (Android OEM behavior varies —
  see <https://dontkillmyapp.com>) or after the app is terminated on iOS.
- No tracking while the **device is off** or **Location Services are disabled**.
- iOS **“Allow Once”** silently fails later background requests — the user must enable
  **Always** in Settings.
- Android 12+ requires the user to explicitly pick **“Allow all the time.”**

---

## 14. Official Expo documentation

- EAS Build overview: <https://docs.expo.dev/build/introduction/>
- EAS CLI reference: <https://docs.expo.dev/eas-cli/>
- Build profiles / `eas.json`: <https://docs.expo.dev/build/eas-json/>
- Development builds: <https://docs.expo.dev/develop/development-builds/introduction/>
- Android credentials & keystore: <https://docs.expo.dev/app-signing/android-credentials/>
- Cloud vs local builds: <https://docs.expo.dev/build/local-builds/>
- Metro: <https://docs.expo.dev/guides/customizing-metro/>
- Expo Location (background): <https://docs.expo.dev/versions/v58.0.0/sdk/location/>
- Expo Task Manager: <https://docs.expo.dev/versions/v58.0.0/sdk/task-manager/>
- EAS Submit: <https://docs.expo.dev/submit/introduction/>
- EAS Update: <https://docs.expo.dev/eas-update/introduction/>