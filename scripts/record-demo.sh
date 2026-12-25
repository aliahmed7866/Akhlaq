#!/usr/bin/env bash
set -euo pipefail
mkdir -p demo
pkg=uk.akhlaq.app.preview
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb install -r android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell pm grant "$pkg" android.permission.POST_NOTIFICATIONS
# This job explicitly tests streaming. Wait for Android's network to resolve
# the same public CDN that production playback uses, without changing the app.
adb shell svc data enable
adb shell svc wifi enable
resolved=false
for attempt in $(seq 1 18); do
  # ICMP delivery is irrelevant. Only check whether the hostname resolved.
  # A network can block echo replies while accepting HTTPS.
  lookup=$(adb shell ping -c 1 -W 1 cdn.islamic.network 2>&1 || true)
  if grep -Eq '^PING ' <<< "$lookup"; then
    resolved=true
    break
  fi
  if [ "$attempt" = 8 ]; then adb shell svc wifi disable; fi
  sleep 2
done
if ! "$resolved"; then
  echo "$lookup"
  echo "Emulator could not resolve the recording host. No media test attempted." | tee demo/connectivity.txt
  exit 1
fi
adb shell settings put system show_touches 1
adb shell settings put system font_scale 1.0
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
# Let the emulator settle and initialise its WebView outside the recording.
adb shell am start -W -n "$pkg/uk.akhlaq.app.MainActivity"
sleep 10
adb shell am force-stop "$pkg"
adb logcat -c
adb shell am instrument -w -r -e online true -e class 'uk.akhlaq.app.ReleaseSmokeTest#onlineAudioDemo' "$pkg.test/androidx.test.runner.AndroidJUnitRunner" | tee demo/test.txt &
test_pid=$!
for attempt in $(seq 1 120); do
  if adb shell run-as "$pkg" test -f files/capture-ready; then break; fi
  if ! kill -0 "$test_pid" 2>/dev/null; then cat demo/test.txt; exit 1; fi
  sleep 1
done
adb shell screenrecord --size 720x1280 --bit-rate 3600000 --time-limit 100 /sdcard/services.mp4 > demo/recorder.log 2>&1 &
pid=$!
sleep 1
adb shell run-as "$pkg" touch files/recording
wait "$test_pid" || true
adb shell 'kill -2 $(pidof screenrecord)' || true
wait "$pid" || true
adb pull /sdcard/services.mp4 demo/services.mp4
adb logcat -d -s AndroidRuntime:E ExoPlayerImplInternal:E DownloadManager:E TestRunner:E > demo/errors.log
echo "$GITHUB_SHA" > demo/commit.txt
grep -Fq 'OK (1 test)' demo/test.txt
