# Akhlaq 2.11.0 release candidate — 5 December 2026

Adds validated full-device JSON export/restore for saved verses/hadiths, settings, calendar notes and practice. Imports require consent and roll back on storage errors. Downloaded audio, native permission state and prayer-alert schedules are excluded. Practice-only import now reports existing days kept unchanged. Support/privacy contact is totastudiosupport@gmail.com; launch is free with no ads.

The previous uk.akhlaq.app 2.10 APK was signed with an Android debug certificate. The Play build has a new private production upload key. A separately signed old-key transfer update enables full backup before uninstall/reinstall. Never publish that helper as a Play release; keep all signing material private.

Validation: 62 Node tests, 21 JVM/Robolectric tests, focused reader/layout/practice/Qibla and full-backup browser suites, release lint/build and signed AAB validation. Lint has no errors and three warnings: API-33-only manifest attribute, required JavaScript in the restricted WebView, and the Media3 service whose controller access is restricted in onGetSession. The Android smoke test selectors now match article-based hadith reading.

Physical Android tests, live policy URL, provider rights/logging review and Play declarations remain outstanding. The readiness file deliberately retains missing evidence as null. See store/DATA-SAFETY.md and content/PROVENANCE.md. No independent scholarly review or production approval is claimed.
