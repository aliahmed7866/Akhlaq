# Akhlaq 3.0.0 · build 15

Android application ID `uk.akhlaq.app`. Minimum API 26. Target and compile API 36. Free, no ads, English controls with multilingual reading. This branch prepares the application for internal testing. Production publication is controlled by the Play Console account owner.

## Build

Install Node 22, JDK 17 and Android SDK platform 36. Use the checked-in Gradle wrapper. From the project root run the following commands.

```sh
npm ci --include=dev --ignore-scripts
npm test
node scripts/prepare-android.mjs
cd android
./gradlew --no-daemon testDebugUnitTest lintRelease bundleRelease assembleRelease
cd ..
python3 scripts/check-release.py android/app/build/outputs/bundle/release/app-release.aab
```

The public verification job produces unsigned inspection files. Sign using the existing upload identity in a private environment. Check that the version code is unused for this package, run Bundletool validation and verify the signing certificate against Play App Signing. Never push a signing key. Screenshots and emulator tests use the separate preview application ID.

## Evidence

- [Release build and manifest checks](https://github.com/aliahmed7866/Akhlaq/actions/runs/51781745726) at commit `b475fef5eecd405192affc76574b22b843622afa`. The bundle check inventories permissions and assets and rejects unexpected native libraries.
- [Full browser and preview checks](https://github.com/aliahmed7866/Akhlaq/actions/runs/51781745707). The layout suite includes large text, keyboard, small widths, focus and recovery. The search suite exercises every assigned topic, all 1,018 IDs, the 48 checked references and filters in multiple writing systems.
- [Publisher comparison](https://github.com/aliahmed7866/Akhlaq/actions/runs/51779716681) and [Arabic, policy and recording checks](https://github.com/aliahmed7866/Akhlaq/actions/runs/51779971714). Review the actual JSON results. A completed comparison workflow only means the job ran.
- [Android emulator acceptance](https://github.com/aliahmed7866/Akhlaq/actions/runs/51781745730). Android 15 and 16 run the offline tests. The separate [online recording](https://github.com/aliahmed7866/Akhlaq/actions/runs/51779716585) checks streaming, Android media controls and a user-requested download. The initial Android 16 consent interaction exposed an instrumentation timing race. The revised test waits for the actual dialog window and confirms the reader accepts a bookmark tap after declining. On the Quran screen all 114 openings are compared with their publisher text, retaining each basmala just once.
- [Privacy policy](PRIVACY.md) and [source review](CONTENT-3.0.md). Text comparison is an edition check. The app does not claim independent theological certification.

The final offline suite passed all nine tests on each of Android 15 and 16. The separate live service test also passed on Android 15.

## Before production

Inspect the Play-delivered build on real phones. Test prayer reminders, Doze, sensor direction, rotation, lock-screen transitions, headset changes, system TTS voices and backup migration. Review the service demonstration, Data safety, IP handling, recording permissions, audience, rating, developer verification and any account-specific closed test. Confirm the public policy link and keep the release branch available. Production sign-off fields in `store/readiness.json` remain unset until the owner has corresponding evidence.

## Foreground services

The [final live test](https://github.com/aliahmed7866/Akhlaq/actions/runs/51781808362) passed playback, pause, stop and a complete download after a network readiness check. The [silent emulator recording](SERVICE-DEMO.md) shows user-initiated Quran playback with Android media controls in the first 22 seconds. From 23 seconds through the end it shows a requested offline download, ending with seven audio parts saved. This is review evidence from a clean Android 15 preview build, with no personal user records or recitation audio. [Video file on GitHub](play-services.mp4).
