# Akhlaq

## 3.0.0 · Android release candidate

This branch builds the standalone Android app and the optional browser version. The Android app works without a server. It includes Quran text in Arabic, English and Urdu, prayer calculations, a Qibla guide, private practice records and a selected hadith library.

- Learn → Hadith has 1,018 reports in 23 topics. Search all three languages, filter by publisher attribution, jump to a page and move through filtered results. “Bukhari 1” and “HadeethEnc 4560” point to the same report. See the [full index](docs/content/hadith-index.csv), [topic counts](docs/content/topic-counts.csv) and [48 cross-references](docs/content/48-bukhari-references.csv).
- Android includes both Quran translations and footnotes. The Rowwad English edition is v1.0.22-csv.1. The Junagarhi Urdu edition is v1.1.3-csv.1. The machine-readable publisher data remains separate from editorial labels and notes.
- Online Quran audio requires a first-use choice. Arabic and English recordings can be saved privately. Urdu audio streams only. This version removes app-managed Urdu recordings from earlier versions. Urdu text remains available offline.
- [Privacy policy](docs/PRIVACY.md) · [Content and recording review](docs/CONTENT-3.0.md) · [Release checks](docs/RELEASE-3.0.md) · [Android build](android/README.md)

Use a verified backup before changing signing identities. Never put an upload key, signing password or a private backup in the repository. Public workflows do not sign the production release.

## Earlier releases

## 2.10.0 — Simpler navigation and focused reading

Hadith opens in a dedicated reading view with Previous, Next and Back to results. Search, filters and your results page stay in place. Learn has fewer competing controls, Today is more compact, Explore opens without the keyboard, and first-time Qibla setup guides you through location before showing the dial. Sources remain collapsed and available when needed. See [changes and validation](docs/STREAMLINED-2.10.md).

## 2.9.0 — Clearer Qibla and a more useful Hadith reader

A labelled gold Kaaba marker, visible alignment guide and stronger sensor checks make Qibla easier to follow. Hadith now includes full narration search across Arabic, English and Urdu, everyday topic filters, saved reading position, size/Arabic preferences and copying with citations. Sources stay collapsed until opened. See [changes, sources and validation](docs/QIBLA-HADITH-2.9.md).

A standalone Android app for prayer times, Qibla, Quran reading and listening, and daily practice. This branch builds an independent APK and production App Bundle; no Termux server is needed for the Android app. An optional browser/Termux version is also included.

Version 2.7.0 release preparation: [build and submission status](docs/PLAY-READINESS-2.7.md), [Play release guide](store/RELEASE.md) and [Android installation](android/README.md). An unsigned bundle is for inspection and cannot be submitted to Google Play.

## Daily experience update · 2.8

- **Explore** in the header finds tools by everyday words such as “tasbeeh”, “reminders”, “text size” or “backup”. It works offline and opens the relevant screen or settings panel.
- **Personalise Today** lets you choose whether the daily verse, practice idea, hadith and calendar appear on your home screen. Prayer times and shortcuts remain available; hidden cards can still be reached from Explore and the tabs.
- Quran search now finds surahs by name, meaning or number. **Go to verse** accepts English, Arabic and Urdu digits, and reader pagination continues into the next surah.
- Reflections save automatically after you pause typing, leave the field, change date or background the app. A visible failure keeps your draft available to retry. Explicit practice backups include current drafts. Weekly totals include habits, reflections and dhikr counts.
- The dhikr counter remembers your phrase and offers optional target vibration. Entering from Today uses today's date; entering from a past Practice day keeps that date visible.
- Invalid saved prayer settings recover safely, and unchanged compass instructions no longer repeatedly announce to screen readers.

The app remains free of paid APIs, accounts and tracking. See [the update notes](docs/DAILY-EXPERIENCE-2.8.md) for validation and device-test limits.

## Set up in Termux

```sh
pkg update
pkg install git nodejs-lts
git clone https://github.com/aliahmed7866/Akhlaq.git
cd Akhlaq
node server.mjs
```

Open [http://127.0.0.1:8786](http://127.0.0.1:8786) in Android Chrome and tap **Install app**. If Chrome does not offer an in-page prompt, open its ⋮ menu, choose **Install and create shortcut** or **Add to Home screen**, then tap **Install**. Open Akhlaq again from its icon.

Wait for **Ready for offline use** in the footer before stopping Termux. Once the app is cached, its timetable, saved location, compass, Quran text and practice tools work without internet or a running server. Termux is needed for the first load, app updates and the optional Termux GPS fallback.

### Update an existing installation

In the Akhlaq folder, run `git pull --ff-only`. Stop the old Akhlaq server with Ctrl+C in its own Termux session if it is still running, then run `node server.mjs`. Akhlaq ships with its prayer engine built and starts without installing packages. Open Akhlaq on the same address. Use **Update & reload** when the app shows that the update is ready. If your installed version predates this button, close all Akhlaq windows and tabs, then relaunch. Using the same browser profile and address keeps your settings and practice entries.

## Learn and reading comfort

The standalone Android branch adds a **Learn** tab with 1,018 publisher-graded sahih Bukhari-attributed narrations in Arabic, English and Urdu, including 12 everyday selections and 48 checked numbered references, nine sourced daily practice ideas and eight Quran-based Prophet story summaries. Read the publisher explanations, search by word or reference (including Urdu numerals), save a hadith and follow source links. A daily hadith appears on Today. Choose one routine to keep it on your home page.

Settings → Reading comfort adjusts app text through 200%; Quran retains its separate reader sizing. Learning content works offline after the browser's initial cache or immediately in the standalone APK. Saved hadiths and the chosen routine stay on the device; the existing practice-export format does not include these new preferences.

See [content provenance and reuse conditions](content/PROVENANCE.md) and the [usability research and validation report](docs/USABILITY.md). The selected references and preserved publisher text are source-checked, not a claim of error-free translations or independent scholarly certification.

## Prayer times and reminders

- Akhlaq starts with Manchester, the Moonsighting Committee method and Hanafi Asr. Use location access or enter coordinates if access is unavailable. Check the time zone when travelling.
- [Adhan](https://github.com/batoulapps/adhan-js) calculates start times locally. Choose your mosque’s method and Asr convention and adjust individual minutes when needed. The [Islamic Relief Manchester timetable](https://www.islamic-relief.org.uk/resources/prayer-timetables/manchester/) is available for comparison. Check your mosque for congregational times or when the app shows unavailable solar times.
- The Hijri date is a civil-calendar estimate. Local moon-sighting dates can differ.
- **Prayer reminders in your calendar** downloads an ICS file for upcoming prayers in the seven-day timetable. Select the prayers and how early to be reminded. Import the file into a calendar that supports event alerts. If you change location or calculation settings, replace the previously imported events.

## Qibla

Set your location before using the dial. Getting your location on the Android Qibla screen starts the compass automatically; otherwise tap **Start compass**. Hold the phone flat, screen-up, and follow the left/right instruction to bring the gold QIBLA marker to the top guide. Reliable alignment shows a check mark and optional one-time vibration. Direction details includes the true-north bearing, approximate distance to the Kaaba and, where supported, magnetic correction. Move away from metal and magnetic cases if the heading jumps. The live compass requires usable north-referenced readings from the browser and phone.

## Browser and Termux location

Grant precise location to Chrome if prompted. To enable the optional Termux fallback, install the [Termux:API Android add-on](https://github.com/termux/termux-api) from the same distribution source as Termux, grant it location access, and run `pkg install termux-api` in Termux.

## Quran

The Today tab shows a verse that changes with the date in your selected time zone. Open it in context, listen in Arabic followed by the selected translation, or choose English or Urdu for the text. The Quran tab includes all 114 surahs, verse references and Arabic, English, and downloaded Urdu phrase search, a saved-verse collection and translation notes. Tap a verse number to set your reading place and use **Continue reading** on Today to return to it. Older bookmarks appear in **Saved verses**.

- English text and footnotes come from the [Rowwad Translation Center edition on QuranEnc](https://quranenc.com/en/browse/english_rwwad), version **1.0.22** (CSV revision 1, 9 December 2026).
- Urdu translation and notes are by [Muhammad Ibrahim Junagarhi via QuranEnc](https://quranenc.com/en/browse/urdu_junagarhi). Tap the **Arabic + اردو** preset or select Urdu on Today while Termux and internet are available. Akhlaq checks the publisher’s CSV against all 6,236 verse references and saves it in this browser for offline reading. The publisher version and transcript are shown under **Quran sources**.
- Arabic is [Tanzil’s Uthmani text](https://tanzil.net/docs/Text_License), version **1.1**. The reader includes both publisher notices.
- The text works offline after the app caches it. Choose **Arabic + English**, **Arabic + اردو**, or **Arabic only** under **Read & listen** to set text and audio together. For separate choices, use **Playback mode** and **Text, size & playback options**.
- **Arabic → Urdu** plays Arabic then Urdu for each verse before moving on. **Urdu only** is also available. Urdu recordings are read by [Shamshad Ali Khan via EveryAyah](https://everyayah.com/recitations_ayat.html); wording may differ from the displayed Junagarhi translation. English audio comes from [QuranEnc](https://quranenc.com/en/audio), and Arabic recitation is by [Mishary Rashid Alafasy via Al Quran Cloud](https://alquran.cloud/cdn). All audio needs internet; no phone speech voice installation is required.
- The player stays above the tabs with previous, pause/replay and next controls. Tap the verse title to return to its text. Adjust speed from 0.75× to 1.5× or turn off **Continue to next verse** under **Text, size & playback options**; paired modes still finish both parts of the selected verse. A failed recording stays on that verse with a retry button. Text, audio and speed preferences are saved. Today’s Listen button plays only the daily verse, in Arabic followed by the selected English or Urdu translation.
- To refresh the bundled text, use `scripts/import-quran.py` with the official QuranEnc CSV, Tanzil numbered Uthmani text and the Al Quran Cloud Quran edition response for chapter metadata.

## Background listening

Press Play once, then press Home, switch apps or lock the screen. Supported browsers expose the current surah, verse and audio language through Android’s media controls, with play/pause, previous/next verse and seeking. The same audio element carries Arabic → English or Arabic → Urdu through each verse; hiding the page does not pause or restart it. Calls, other media apps and Android power management may interrupt playback.

Fully closing or force-stopping the app/browser can still end a web player. Akhlaq saves the verse, current language and playback position every five seconds, and on pause or backgrounding. Reopen and tap **Resume**; playback never restarts audibly without your action. **Stop** clears the listening session. Updates ask you to pause first, and pull-to-refresh is suppressed while the player is open in supported browsers.

This paragraph describes the browser/Termux player. The standalone Android app uses a foreground media service. Lock-screen availability and background lifetime depend on the browser and Android device. No screen wake lock or unrelated Termux service is used.

## Practice and backup

Log each prayer from Today or Practice. Both screens use the same log. Track daily habits, keep reflections, and browse the past week in Practice. The dhikr counter saves progress by day and phrase and supports personal targets of 33, 99 or 100. These targets are counter settings. Use **Back up your practice** to export a JSON file. Restore fills dates missing on the device. Browser data is local to the address and profile, and clearing it removes your entries.

For development, run `npm ci` to install the build and test dependencies. Run `npm run build:engine` and commit the updated `public/engine.js` when prayer calculation code or dependencies change. Run `npm test` to verify the calculation engine, compass math, calendar files, backup format and offline package.

Optional browser regression: install Python Playwright and its Chromium browser, then run `python scripts/check-player-browser.py`. This uses generated audio to check verse transitions, media controls and exact-position resumption; physical Android background and lock-screen testing is still required. Set `CHROMIUM_PATH` to use an existing Chromium executable.

## Standalone Android branch

The Android project is in the `android/` directory on this release branch. See [Android setup and preview notes](android/README.md) for building, installing, offline downloads and device verification. The Termux web app remains usable from this source tree.


## Version 2.2 additions

Location-first setup without a city dropdown; optional Android prayer alerts and advance reminders; attributed spoken adhan; Quranic dua directory; seven dhikr counters; six traditional kalimat learning cards; five pillars; estimated Hijri calendar, upcoming readings and private date notes; offline-device English narration of original cited stories. See `docs/FEATURE-RESEARCH.md` and `content/PROVENANCE.md` for the comparison, sources, reuse terms and limitations. Calendar notes, practice marks and narration progress remain local and are not included in the existing practice-export format.

### 2.3.0 refinement

The compass now uses reported sensor accuracy, north-referenced fallbacks, fresh-sample confirmation and magnetic-interference checks. Today has simpler prayer logging and direct reminder access. See [compass and UI review](docs/COMPASS-REFINEMENT.md) for decisions, checks and physical-device limits.

### 2.3.1 location repair

Use current location now calls Android location providers directly in the APK. It supports approximate permission, bounded requests, cancellation, and distinct permission/service-off recovery actions. Location updates no longer depend on validating unrelated draft settings. See [location repair and tests](docs/LOCATION-FIX.md).

### 2.4.0 interface refinement

A clearer phone interface with labelled navigation icons, compact prayer utilities, a Quran toolbox for search/saved verses/advanced options, visible playback language, and expandable learning filters. Dhikr now has a larger count button and displays the selected Arabic phrase and transliteration. Settings → Reading comfort offers Night, Day and Follow phone appearance; text size remains independent. No content editions, prayer calculations or location permissions changed. See [UI review](docs/UI-REFINEMENT.md) for checks and limitations.

### 2.5.0 deeper refinement

Qibla gives one short confirmation buzz after a reliable steady match, with a saved off switch and protection against repeated buzzing. Counter/player layouts and keyboard overlays are more resilient, and reader/prayer options have clearer labels. The offline hadith library now has 1,018 records with paged browsing, title/reference search, English/Urdu switching, saves and source notices. See [deep refinement notes](docs/DEEP-REFINEMENT.md) and [content provenance](content/PROVENANCE.md).

## 2.6.0 refinement

[Research and verification](docs/REFINEMENT-2.6.md): complete paginated Quran search, direct saved-verse access with undoable removal, a compact audio player with guarded per-part seeking, clearer hadith reference search and direct prayer-calculation navigation. Existing Quran translations, 1,018 source-attributed hadiths, Qibla feedback and reminders are retained.
