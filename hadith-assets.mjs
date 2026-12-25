import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {gunzipSync, gzipSync} from 'node:zlib';

function requireMatch(condition, message) {
  if (!condition) throw Error(message);
}

export async function loadHadithAssets() {
  const type = 'application/json; charset=utf-8';
  const index = JSON.parse(gunzipSync(await readFile(new URL('./data/hadith-index.json.gz', import.meta.url))));
  const topics = JSON.parse(await readFile(new URL('./content/hadith-topics.json', import.meta.url)));
  const {references} = JSON.parse(await readFile(new URL('./content/bukhari-references.json', import.meta.url)));
  const assets = new Map();
  const entries = new Map(index.hadiths.map(entry => [entry.id, entry]));
  requireMatch(entries.size === index.hadiths.length, 'Duplicate HadeethEnc ID');
  const seen = new Set();
  for (const [chunk, meta] of Object.entries(index.chunks)) {
    requireMatch(/^\d{2}$/.test(chunk), 'Invalid hadith chunk');
    const compressed = await readFile(new URL('./data/hadith/' + chunk + '.json.gz', import.meta.url));
    const body = gunzipSync(compressed);
    requireMatch(createHash('sha256').update(body).digest('hex') === meta.sha256, 'Changed hadith chunk ' + chunk);
    const rows = JSON.parse(body).hadiths;
    requireMatch(rows.length === meta.count, 'Bad hadith count');
    assets.set('/hadith/' + chunk + '.json', {body, compressed, type});
    for (const row of rows) {
      const entry = entries.get(row.id);
      requireMatch(!seen.has(row.id) && entry?.chunk === chunk && row.sourceRecordSha256 === entry.sourceRecordSha256, 'Mismatched index ' + row.id);
      seen.add(row.id);
      const {en, ur} = row.translations;
      for (const lang of ['en','ur']) {
        const record = row.translations[lang];
        requireMatch(record.id === row.id && record.lang === lang && record.link === 'https://hadeethenc.com/' + lang + '/browse/hadith/' + row.id &&
          entry.titles[lang] === record.title && record.grade_ar === 'صحيح' && /البخاري|متفق عليه/.test(record.takhrij_ar),
          'Review publisher attribution for ' + row.id);
      }
      const differs = en.takhrij_ar !== ur.takhrij_ar;
      requireMatch(differs === (row.id === '10883'), 'Review differing attribution ' + row.id);
      entry.attribution = differs ? 'different' : en.takhrij_ar === 'متفق عليه' ? 'agreed'
        : en.takhrij_ar === 'رواه البخاري' ? 'bukhari' : 'parallel';
      entry.collection = {agreed:'Bukhari & Muslim', bukhari:'Bukhari', parallel:'Parallel reports', different:'Editions differ'}[entry.attribution];
      if (en.hadith_text_ar !== ur.hadith_text_ar) entry.urduArabic = ur.hadith_text_ar;
      if (en.title_ar !== ur.title_ar) entry.urduTitleArabic = ur.title_ar;
      if (row.id === '66392') entry.label = 'Washing the heels during ablution';
      if (row.id === '5931') entry.label = 'Images on a curtain';
      entry.searchText = [en.hadith_text_ar, en.hadith_text, ur.hadith_text];
      entry.topics = [];
    }
  }
  requireMatch(seen.size === entries.size, 'Missing narrations');
  for (const [id, [number, label]] of Object.entries(references)) {
    const entry = entries.get(id);
    requireMatch(entry && !entry.bukhari && Number.isInteger(number) && number > 0, 'Review reference ' + id);
    entry.bukhari = number;
    entry.label = label;
  }
  index.topics = Object.keys(topics.sections);
  for (const group of [topics.sections,topics.additional]) {
    for (const [name, ids] of Object.entries(group)) {
      for (const id of ids) {
        const entry = entries.get(String(id));
        requireMatch(index.topics.includes(name) && entry && !entry.topics.includes(name) &&
          (group === topics.sections ? !entry.topics.length : entry.topics.length), 'Review topic for '+id);
        entry.topics.push(name);
      }
    }
  }
  requireMatch(index.hadiths.every(entry => entry.topics.length), 'Missing primary topic');
  for (const ids of topics.related) {
    for (const id of ids) {
      const entry = entries.get(String(id));
      requireMatch(entry && !entry.related, 'Invalid related report ' + id);
      entry.related = ids.filter(other => other !== id).map(String);
    }
  }
  // All labels are separate navigation metadata. The publisher records remain intact.
  const body = Buffer.from(JSON.stringify(index));
  assets.set('/hadith-index.json', {body, compressed:gzipSync(body), type});
  return assets;
}
