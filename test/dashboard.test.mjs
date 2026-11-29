import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findDestinations, cleanHomePreferences, destinations } from '../public/dashboard.js';
import { loadAssets } from '../assets.mjs';

test('Explore finds tasks through ordinary terms without a network search', () => {
  assert.equal(findDestinations('  TASBEEH ')[0].href, '#dhikr');
  assert.equal(findDestinations('text size')[0].href, '#settings/appearance');
  assert.equal(findDestinations('restore')[0].href, '#settings/backup');
  assert.equal(findDestinations('notification')[0].href, '#settings/reminders');
  assert.equal(findDestinations('Quran Urdu').length, 1);
  assert.deepEqual(findDestinations('<script>'), []);
  assert.equal(findDestinations('').length, destinations.length);
});
test('Today preferences retain explicit choices and recover malformed values', () => {
  assert.deepEqual(cleanHomePreferences({verse: false, hadith: 'false', calendar: null, unknown: false}), {verse:false, practice:true, hadith:true, calendar:true});
  assert.deepEqual(cleanHomePreferences(null), {verse:true, practice:true, hadith:true, calendar:true});
});
test('new experience modules are bundled and cached offline', async () => {
  const assets = await loadAssets();
  for (const path of ['/dashboard.js', '/settings-validation.js']) {
    assert.ok(assets.has(path));
    assert.ok(assets.get('/sw.js').body.includes(JSON.stringify(path)));
  }
});
