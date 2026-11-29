# Streamlined daily use — 2.10.0

Reviewed 29 November 2026. Builds on the Qibla and Hadith improvements in 2.9.0.

## Reading and navigation

- Opening a hadith presents one narration, with Previous, Next and Back to results. Previous/Next follows the current filtered collection when the selected narration belongs to it. Direct links outside that selection use the full collection.
- Returning restores the search, filters, results page and focus to the opened result. Enter/Go dismisses the search keyboard. Pending search updates cannot unexpectedly close a narration.
- Language and reading options remain available in the reader. Reading size, Arabic preference, saved narrations and last-read position retain their existing storage formats.
- Learn prioritises Hadith, Routines and Stories. Related learning tools sit in an expandable section. Search is near the top; filters stay closed until needed.
- Today has a smaller greeting, a short daily Hadith preview with a route to the full text, and a direct Hadith shortcut. Personalisation controls remain available.
- Explore initially focuses its Close button, allowing users to browse tools without opening the keyboard. Search remains available on tap.
- Source details, editions, explanations and references remain accessible through disclosures; the underlying publisher texts and citation records are unchanged.

## Qibla setup

The dial appears only after a location is confirmed. First-time setup explains the next step and links directly to manual coordinates. Saving that manual location returns to Qibla. Successful GPS setup on the visible Android Qibla screen starts the compass without an additional tap. Location requests completed while another screen is visible do not start the sensor. Vibration and calibration controls are grouped under Compass help & options.

The sensor calibration, tilt, interference, reported-accuracy, stale-reading and alignment checks from 2.9 remain in place. This update simplifies interaction; it does not claim measured hardware accuracy improvements.

## Validation and delivery

- 59 Node tests cover calculations, compass math, backups, content and offline assets.
- Browser regressions cover 156 learning layouts, 96 detailed control/text layouts, 48 daily-page layouts and 12 dialog layouts, plus 48 new mobile/landscape reader layouts at standard and 200% text in light/dark appearance.
- Focused flow checks cover filtered Previous/Next, explicit and browser Back, page and search restoration, rapid search-to-reader navigation, language persistence, manual location return and Explore keyboard behaviour.
- Native-bridge checks cover location success/recovery/cancellation, one-time automatic compass start, alignment vibration, sensor failure states, audio controls and offline Urdu. Qibla/Hadith regressions also verify marker visibility, sensor rejection, full-text search and citations.
- The signed release passed 21 Android unit tests and lint with zero errors (three existing warnings). Physical phone compass, TalkBack and installation testing remain necessary for device-specific behaviour; browser/native mocks do not substitute for those tests.

Version code 13, version 2.10.0, package `uk.akhlaq.app`. The signing certificate is retained from 2.9.0, allowing an in-place update from that build without a data reset. No data migration is introduced. Existing practice JSON backups still exclude saved reading preferences. The separate older 2.8 preview package is unchanged. No Play Store publication is claimed.
