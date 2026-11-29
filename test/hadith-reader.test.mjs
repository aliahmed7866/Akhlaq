import test from 'node:test';
import assert from 'node:assert/strict';
import { loadHadithAssets } from '../hadith-assets.mjs';
import { matchesHadith, normaliseSearch, hadithCitation } from '../public/learning.js';
import { readHeading } from '../public/compass.js';

test('full-text index exactly retains all three narration texts and finds body-only phrases', async () => {
  const assets = await loadHadithAssets(), index = JSON.parse(assets.get('/hadith-index.json').body);
  let bodyOnly = 0;
  for (const [chunk] of Object.entries(index.chunks)) {
    for (const row of JSON.parse(assets.get('/hadith/' + chunk + '.json').body).hadiths) {
      const entry = index.hadiths.find(h => h.id === row.id), en = row.translations.en, ur = row.translations.ur;
      assert.deepEqual(entry.searchText, [en.hadith_text_ar, en.hadith_text, ur.hadith_text]);
      const text = normaliseSearch(entry.searchText.join(' '));
      for (const narration of entry.searchText) {
        const phrase = narration.split(/\s+/).slice(-8).join(' ');
        assert.ok(matchesHadith(entry, phrase, text));
        if (!normaliseSearch(Object.values(entry.titles).join(' ')).includes(normaliseSearch(phrase))) bodyOnly++;
      }
    }
  }
  assert.ok(bodyOnly > 1000);
});
test('copied sources keep version, canonical URL and distinguish publisher ID from a checked book number', async () => {
  const assets = await loadHadithAssets(), index = JSON.parse(assets.get('/hadith-index.json').body);
  for (const entry of index.hadiths.slice(0, 16)) {
    const row = JSON.parse(assets.get('/hadith/' + entry.chunk + '.json').body).hadiths.find(h => h.id === entry.id);
    for (const language of ['en','ur']) {
      const citation = hadithCitation({...entry,...row}, language, index.editions);
      assert.ok(citation.includes(index.editions[language].version));
      assert.ok(citation.includes(row.translations[language].link));
      if (!entry.bukhari) assert.ok(!citation.includes('https://sunnah.com/bukhari:'));
      else assert.ok(citation.includes('https://sunnah.com/bukhari:' + entry.bukhari));
    }
  }
});
test('a good fused estimate cannot mask a reported unreliable magnetometer', () => {
  const event = {magneticHeading: 20, beta: 0, gamma: 0, accuracyStatus:3, headingAccuracy:3, magneticAccuracy:0};
  assert.equal(readHeading(event,0,3).issue, 'calibration');
  assert.equal(readHeading({...event,magneticAccuracy:3},0,3).heading, 23);
  assert.equal(readHeading({...event,magneticAccuracy:undefined},0,3).heading, 23);
});
