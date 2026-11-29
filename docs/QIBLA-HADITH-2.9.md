# Qibla and Hadith improvements — 2.9.0

Reviewed 29 November 2026. Based on the current `android-standalone` branch (2.8.0).

## Qibla

The destination is a large gold Kaaba marker with a permanent QIBLA label, readable at every rotation. A separate fixed top guide represents the top of the phone. Plain left/right instructions, a check mark and the existing one-shot vibration make alignment recognizable without relying only on color. Start and Recheck are above the dial. Calibration, technical details and source links remain expandable.

Android now tries the geomagnetic rotation sensor if registration of the preferred fused sensor fails. A fresh magnetometer's reported poor calibration blocks confirmation even when the fused sensor claims a good heading. Native sample timestamps reject replayed/out-of-order readings; the freshness timer still clears a stopped feed. Screen rotation resets smoothing for browser readings as well as native readings. A small 4° entry/6° exit hysteresis reduces alignment flicker, while fresh stability and actual reported accuracy are still required. No invented sensor error or game-rotation north reference is used.

Existing true-north correction, tilt checks, magnetic-strength checks, location-uncertainty handling and unknown-accuracy behavior remain. These are conservative reliability checks, not a measured improvement in physical compass accuracy. Physical phone tests against a trusted reference outdoors are still needed; plausible-strength magnetic distortion cannot always be detected.

## Hadith

- Search all 1,018 offline narration texts in Arabic, English and Urdu, as well as titles and supported reference numbers. The local search index is derived from the unchanged publisher records when preparing app assets. The importer also supports producing this metadata. No new narration or translation is generated.
- Enter/Go dismisses the keyboard and takes focus to the results. Everyday topic filtering, saved-only browsing and existing pagination work together. Collapsed long titles are visually limited to three lines; opening a card shows the full title and narration.
- Reading size, optional always-visible Arabic and the last successfully opened narration persist on the device. Continue reading opens that narration directly.
- Each narration has a collapsed **Sources & reference** panel with publisher, edition, exact publisher ID, published grade, collection attribution, original link and separately checked Bukhari number where available. Publisher IDs never become invented Bukhari numbers.
- Copy text includes its source and edition. Copy reference is available inside Sources. The Android clipboard bridge accepts only bounded text from the existing trusted packaged origin.
- Today citations and Quran references for story passages also use collapsed source panels. Publisher wording, explanations, benefits, original hashes and edition transcripts remain intact.
- Missing narration routes explain the problem and leave browsing available. Existing lazy-load retries, offline cache and saved preferences remain compatible. Existing practice backups still cover practice entries, not reading preferences.

## Research sources

- [Android position sensors](https://developer.android.com/develop/sensors-and-location/sensors/sensors_position): north-referenced sensor choices and coordinate transforms.
- [Android SensorEvent](https://developer.android.com/reference/android/hardware/SensorEvent): actual heading-error estimates and sensor units.
- [NOAA World Magnetic Model](https://www.ncei.noaa.gov/products/world-magnetic-model): model scope and limitations. Existing bundled WMM remains the correction source.
- [HadeethEnc English version check](https://hadeethenc.com/en/check/en/v1.25.0) and [Urdu version check](https://hadeethenc.com/en/check/ur/v1.36.0): both publisher pages reported the bundled editions current when opened on 29 November 2026. No replacement publisher download is claimed. The terms homepage returned HTTP 429 on the final direct check; existing recorded reuse conditions are retained.
- [Sunnah.com source/numbering explanation](https://beta.sunnah.com/about): numbered editions and parallel narrations require care. Existing reviewed cross-references are preserved, without copying its translations.

## Validation

`npm test` covers 59 tests, including exact full-text index correspondence, citation construction and magnetometer calibration rejection. Browser checks cover 156 learning layouts, 96 detailed control/text layouts, offline non-featured narrations, sources closed by default, copying citations, persistent reading options, body-only search, missing routes, marker visibility in eight directions, reliable alignment, repeated samples, stale readings and calibration rejection. Native unit tests, lint and APK packaging are also run for the delivered build.

The delivered APK uses the production package `uk.akhlaq.app` and the retained private key from the existing signing backup. The prior 2.8.0 APK used `uk.akhlaq.app.preview` and a different certificate, for which no matching private key was available. This build therefore installs alongside it, preserving old app data. Existing practice JSON backups can be restored; saved reading preferences are not part of that format. Future updates must retain this package and key. No physical-device accuracy measurement or Play Store publication is claimed.
