import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { loadHadithAssets } from '../hadith-assets.mjs';
const canonical = value => JSON.stringify(Object.fromEntries(Object.keys(value).sort().map(key => [key, typeof value[key] === 'object' ? JSON.parse(canonical(value[key])) : value[key]])));
const sha = value => createHash('sha256').update(value).digest('hex');

test('all 1018 offline hadith records preserve complete EN/UR publisher fields, hashes and actual attribution', async () => {
  const assets = await loadHadithAssets();
  const index = JSON.parse(assets.get('/hadith-index.json').body);
  const featured = JSON.parse(await readFile(new URL('../public/hadith.json', import.meta.url)));
  assert.equal(index.hadiths.length, 1018);
  assert.equal(new Set(index.hadiths.map(h => h.id)).size, 1018);
  assert.equal(index.hadiths.filter(h => h.featured).length, 12);
  assert.deepEqual(index.editions, featured.editions);
  const {references} = JSON.parse(await readFile(new URL('../content/bukhari-references.json', import.meta.url)));
  assert.equal(Object.keys(references).length,36);
  assert.equal(new Set(index.hadiths.filter(h => h.bukhari).map(h => h.bukhari)).size,48);
  assert.equal(index.hadiths.filter(h=>h.bukhari).length,48);
  assert.equal(index.topics.length,23);
  assert.ok(index.hadiths.every(h => h.topics.length && h.topics.every(t => index.topics.includes(t))));
  assert.deepEqual(index.hadiths.filter(h => h.attribution==='different').map(h=>h.id),['10883']);
  assert.equal(index.hadiths.filter(h => h.attribution==='agreed').length,818);
  assert.equal(index.hadiths.filter(h => h.attribution==='bukhari').length,197);
  assert.equal(index.hadiths.filter(h => h.attribution==='parallel').length,2);
  let count = 0;
  for (const [chunk, meta] of Object.entries(index.chunks)) {
    const body = assets.get('/hadith/' + chunk + '.json').body;
    assert.equal(sha(body), meta.sha256);
    const bundle = JSON.parse(body);
    assert.deepEqual(bundle.editions, index.editions);
    assert.equal(bundle.hadiths.length, meta.count);
    for (const row of bundle.hadiths) {
      count++;
      const entry = index.hadiths.find(h => h.id === row.id);
      assert.equal(entry.chunk, chunk);
      assert.equal(row.sourceRecordSha256, sha(canonical(row.translations)));
      assert.equal(entry.sourceRecordSha256, row.sourceRecordSha256);
      for (const language of ['en', 'ur']) {
        const record = row.translations[language];
        assert.equal(Object.keys(record).length, 15);
        assert.equal(record.id, row.id);
        assert.equal(record.lang, language);
        assert.equal(record.grade_ar, 'صحيح');
        if (!entry.featured) assert.ok(['رواه البخاري', 'متفق عليه'].includes(record.takhrij_ar));
        assert.equal(record.link, `https://hadeethenc.com/${language}/browse/hadith/${row.id}`);
        assert.equal(record.title, entry.titles[language]);
        assert.ok(record.hadith_text && record.hadith_text_ar);
        assert.equal(typeof record.explanation, "string");
      }
      if (entry.featured) {
        const source = featured.hadiths.find(h => h.id === row.id);
        assert.deepEqual(row.translations, source.translations);
        assert.equal(entry.bukhari,source.bukhari);
      } else if (Object.hasOwn(references,row.id)) {
        assert.deepEqual([entry.bukhari,entry.label],references[row.id]);
      }
      else assert.equal(entry.bukhari, null, 'Never fabricate a Bukhari number from a publisher ID');
    }
  }
  assert.equal(count, index.hadiths.length);
});

import { parseHadithQuery, filterLibrary, buildSearchText } from '../public/learning.js';
test('every assigned topic, multilingual reference and attribution resolves to the intended ID set', async () => {
  const data = JSON.parse((await loadHadithAssets()).get('/hadith-index.json').body);
  const texts = new Map(data.hadiths.map(h => [h.id,buildSearchText(h)]));
  const find = (query='', options={})=>filterLibrary(data.hadiths,texts,{query,...options}).map(h=>h.id);
  for (const name of data.topics) {
    const entries=find('',{topic:name});
    assert.ok(entries.length>0);
    assert.deepEqual(entries,data.hadiths.filter(h=>h.topics.includes(name)).map(h=>h.id));
    assert.equal(new Set(entries).size,entries.length);
  }
  for (const q of ['Bukhari 1','صحیح بخاری ۱','البخاري ١','Sahih al-Bukhari: 1','HadeethEnc #۴۵۶۰','id 004560']) assert.deepEqual(find(q),['4560'],q);
  assert.deepEqual(find('HadeethEnc 1'),[]);
  assert.deepEqual(find('...',{}),[]);
  assert.deepEqual(find('',{attribution:'different'}),['10883']);
  assert.deepEqual(find('',{saved:new Set(['5351','4560']),scope:'numbered',order:'book'}),['4560','5351']);
  assert.equal(find('',{scope:'numbered'}).length,48);
  assert.equal(find('',{scope:'featured'}).length,12);
  assert.equal(data.hadiths.filter(h=>h.urduArabic).length,49);
  assert.equal(parseHadithQuery('Bukhari: ٦١١٤').number,'6114');
  for(const row of data.hadiths) {
    assert.deepEqual(find('HadeethEnc '+row.id),[row.id]);
    if(row.bukhari) assert.deepEqual(find('Bukhari '+row.bukhari),[row.id]);
  }
});
