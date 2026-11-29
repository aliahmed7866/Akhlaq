# Akhlaq 2.8 daily experience

This update builds on the Android 2.7 branch, retaining its native playback, offline translations, 1,018-record hadith library, location recovery and existing practice data.

## Changes

- Refined Today hierarchy, prayer-card layout, daytime/nighttime surfaces and responsive spacing.
- Offline Explore dialog with 17 destinations, task-keyword matching, empty-result recovery, keyboard focus and direct settings-panel links.
- Optional Today cards with persistent, validated preferences; secondary tools stay available in navigation.
- Quran surah lookup, direct ayah entry in three numeral systems, page progress, cross-surah pagination and cleanup of stale search controls.
- Reflection autosave with failure/retry, date-specific drafts, backup coverage and field-level writes that preserve other changes.
- More useful weekly practice totals, persistent dhikr phrase and opt-in target vibration. The native target handler is separate from compass feedback.
- Compass live-region deduplication and safe recovery from malformed persisted prayer settings.
- Android Back dismisses an open dialog before leaving its screen.

No religious texts, prayer calculations, permissions, paid services, analytics or account requirements were added or changed. Existing storage keys are preserved. New preferences remain local to this installation.

## Verification

Node tests cover prayer calculations, Quran/hadith integrity, compass math and announcement behavior, location recovery, media state, backups, discovery, settings recovery and new reader navigation.

Browser regression suites exercise real app pages, both themes, narrow/landscape layouts, enlarged text, search/saved content, offline startup and learning, reflection persistence and storage failure, modal focus, audio transitions and native-bridge behavior. Browser audio uses synthetic recordings; Android bridge tests use the actual downloaded Urdu edition and simulated native events.

The preview workflow now runs on pull requests into `android-standalone`, builds the preview and instrumentation APKs, runs unit tests/lint, and includes the new browser regressions. Native-device tests include Back dismissal of Explore.

Physical phone haptics, TalkBack, OEM keyboard behavior, GPS/compass accuracy and long-running lock-screen audio still require device checks. Browser simulations do not establish Android hardware behavior. The update does not claim Play Store readiness or production signing.
