# Text, attribution and recording review

Reviewed 25 December 2026 for the free, ad-free educational build of Akhlaq 3.0.0. Keep this file with the release record. It documents source comparisons and the basis for use. It is neither a scholarly endorsement nor a separate licence from a rights holder.

## Quran

- **Arabic.** All 6,236 numbered Uthmani verses in all 114 surahs match [Tanzil 1.1](https://tanzil.net/download/) with pause marks, sajdah, tatweel and sequential tanween enabled. An initial comparison with different export options showed diacritic differences. Repeating it with the matching Tanzil options produced zero differences. No Arabic verses were rewritten. The new reader removes the duplicate heading above opening verses that already include the basmala. The [original notice and attribution conditions](https://tanzil.net/docs/Text_License) are retained.
- **English.** Updated Rowwad Translation Center to [v1.0.22-csv.1](https://quranenc.com/en/browse/english_rwwad), dated 9 December 2026. There were 2,947 rows with changes to the translation or footnotes compared with the previous release. This figure includes editorial changes in the source edition. It does not mean that 2,947 verses were wrong.
- **Urdu.** Retained Muhammad Ibrahim Junagarhi [v1.1.3-csv.1](https://quranenc.com/en/browse/urdu_junagarhi). Both translations and their footnotes matched all source rows, including verse IDs and order. Edition notices also matched. Follow [QuranEnc’s republication conditions](https://quranenc.com/en/home/about/conditions) and check for updated editions before future releases.

## Hadith selection

Compared 1,018 distinct IDs in both official [English](https://hadeethenc.com/en/browse/download/en/csv) and [Urdu](https://hadeethenc.com/en/browse/download/ur/csv) downloads. All 15 fields matched for each of the 2,036 language records. The English edition is v1.25.0 and Urdu is v1.36.0. The app preserves the [publisher’s conditions](https://hadeethenc.com/en/home), credits and notices. All grades are the publisher’s. This represents a selection and does not cover all of Sahih al-Bukhari.

| Attribution group in the source data | Records |
| --- | ---: |
| Bukhari and Muslim | 818 |
| Bukhari alone | 197 |
| Parallel reports | 2 |
| Edition attribution differs | 1 |

Every entry has one principal topic. Another 229 topic assignments support browsing from related subjects. Topic names and short headings are editorial navigation aids. “Bukhari 1” resolves to HadeethEnc 4560. Unverified Bukhari numbers are left blank. The 48 cross-references were examined against parallel reports on Sunnah.com. Narrators and report content matter because different editions can use different numbering or wording. No third-party parallel translation was substituted into the app.

- The 49 records with differing Arabic wording across English and Urdu editions keep both source versions. The selected language controls the displayed Arabic. Search covers both. See the matching column in content/hadith-index.csv.
- [10883 in English](https://hadeethenc.com/en/browse/hadith/10883) and [10883 in Urdu](https://hadeethenc.com/ur/browse/hadith/10883) differ in collection attribution. The reader shows the distinction and points to [Bukhari 750](https://sunnah.com/bukhari:750).
- For 5346, [Bukhari 6021](https://sunnah.com/bukhari:6021) corresponds to Jabir’s report. For 4182, [Bukhari 5971](https://sunnah.com/bukhari:5971) corresponds to the first report. The app distinguishes the parallel reports. Publisher typographical issues in 5931 and 66392 are flagged separately. Use the [publisher correction channel](https://hadeethenc.com/en/home/contact) for source amendments.
- The CSV files carry editorial metadata, reference URLs and hashes. Use content/48-bukhari-references.csv for the numbered subset and content/topic-counts.csv to compare primary and combined counts. Counts overlap when secondary topics are included.

## Devotional references and limitations

All ten cited Quran ranges for the eight Prophet stories and the eight dua entries were checked for valid verse boundaries. The dua about ease now points readers through 20:25–28. The days of Tashriq include [Muslim 1141b](https://sunnah.com/muslim:1141b) for remembrance alongside [1141a](https://sunnah.com/muslim:1141a). The [five pillars](https://sunnah.com/bukhari:8), [last ten nights](https://sunnah.com/bukhari:2017), [Eid fasting](https://sunnah.com/bukhari:1992), [Arafah](https://sunnah.com/muslim:1162a) and [Ashura](https://sunnah.com/bukhari:2004) use cited reports. The six kalimat are presented as a traditional teaching collection. No universal recitation count is asserted. Calculated dates and prayer times require local judgement.

Publisher agreement, verified links and checked verse boundaries establish fidelity and traceability. They do not establish independent hadith authentication, an exhaustive theological review or a ruling for any individual. Ask a qualified reviewer to evaluate contested wording and the app’s editorial choices if appropriate.

## Audio and attribution

| Use | Source and basis |
| --- | --- |
| Arabic Quran recitation | Mishary Rashid Alafasy via [Al Quran Cloud](https://alquran.cloud/terms-and-conditions). The service permits educational streaming and downloading, with rights retained by the reciters. Review before any commercial change or high-volume use. |
| English translation audio | Rowwad via the [QuranEnc verse audio endpoint](https://quranenc.com/en/home/api) with the project’s [translation conditions](https://quranenc.com/en/home/about/conditions). The app streams or saves requested recordings privately. These pages establish publication and integration guidance. They do not constitute a separate signed sound-recording licence. Confirm the intended recording use with the provider if a separate grant is needed before distribution. |
| Urdu audio | Shamshad Ali Khan via EveryAyah, operated by Quran Foundation. [Direct-host guidance](https://api-docs.quran.foundation/docs/tutorials/faq/) requires credit and limits retention of downloads. The app streams Urdu, disables new Urdu downloads and retires old managed copies. The displayed Urdu text may use different wording. |
| Adhan | [Adhan wiki.oga](https://commons.wikimedia.org/wiki/File:Adhan_wiki.oga) by Jarih, 29 March 2007, [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). Compared byte for byte to the original. Attribution and link are in the app notices. |
| Narration | Installed offline English text-to-speech voice for the app’s own summaries. Pronunciation and availability vary. |

The Arabic, English and Urdu test URLs returned audio MIME types. Those tests establish endpoint availability only. They do not guarantee ongoing service, third-party logging practices or rights. Keep attribution intact, follow updates and review any rights-holder requests. Quran streams and third-party recordings are excluded from the submission ZIP.
