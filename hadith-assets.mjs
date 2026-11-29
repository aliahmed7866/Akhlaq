import { readFile } from 'node:fs/promises';
import { gunzipSync, gzipSync } from 'node:zlib';

export async function loadHadithAssets() {
  const type = 'application/json; charset=utf-8';
  const compressed = await readFile(new URL('./data/hadith-index.json.gz', import.meta.url));
  const body = gunzipSync(compressed);
  const index = JSON.parse(body);
  const assets = new Map();
  const entries = new Map(index.hadiths.map(entry => [entry.id, entry]));
  for (const chunk of Object.keys(index.chunks)) {
    if (!/^\d{2}$/.test(chunk)) throw Error('Invalid hadith chunk');
    const compressed = await readFile(new URL('./data/hadith/' + chunk + '.json.gz', import.meta.url));
    const chunkBody = gunzipSync(compressed);
    assets.set('/hadith/' + chunk + '.json', {body:chunkBody, compressed, type});
    for (const row of JSON.parse(chunkBody).hadiths) {
      const { en, ur } = row.translations;
      entries.get(row.id).searchText = [en.hadith_text_ar, en.hadith_text, ur.hadith_text];
    }
  }
  // Derive the search index from intact publisher records; source chunks stay byte-identical.
  const searchIndex = Buffer.from(JSON.stringify(index));
  assets.set('/hadith-index.json', {body:searchIndex, compressed:gzipSync(searchIndex), type});
  return assets;
}
