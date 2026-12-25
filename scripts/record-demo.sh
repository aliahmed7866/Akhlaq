#!/usr/bin/env bash
set -euo pipefail
mkdir -p demo
pkg=uk.akhlaq.app.preview
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell pm grant "$pkg" android.permission.POST_NOTIFICATIONS
adb shell settings put system show_touches 1
adb shell settings put system font_scale 1.0
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb logcat -c
adb shell screenrecord --size 720x1280 --bit-rate 3600000 --time-limit 100 /sdcard/services.mp4 > demo/recorder.log 2>&1 &
pid=$!
sleep 1
adb shell am instrument -w -r -e online true -e class 'uk.akhlaq.app.ReleaseSmokeTest#onlineAudioDemo' "$pkg.test/androidx.test.runner.AndroidJUnitRunner" | tee demo/test.txt
adb shell 'kill -2 $(pidof screenrecord)' || true
wait "$pid" || true
adb pull /sdcard/services.mp4 demo/services.mp4
adb logcat -d -s AndroidRuntime:E ExoPlayerImplInternal:E DownloadManager:E TestRunner:E > demo/errors.log
echo "$GITHUB_SHA" > demo/commit.txt
grep -Fq 'OK (1 test)' demo/test.txt
