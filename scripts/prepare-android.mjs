import {mkdir, cp, readFile, writeFile, rm} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {loadHadithAssets} from '../hadith-assets.mjs';

const output = new URL('../android/app/build/generated/assets/', import.meta.url);
await rm(output, {recursive:true, force:true});
await mkdir(output, {recursive:true});
await cp(new URL('../public/', import.meta.url), output, {recursive:true});
// An Android release must never silently swap editions, even when built online.
for (const name of ['quran', 'urdu']) {
  const body = gunzipSync(await readFile(new URL('../data/' + name + '.json.gz', import.meta.url)));
  const edition = JSON.parse(body);
  if (name === 'quran' ? edition.englishVersion !== 'v1.0.22-csv.1' : edition.version !== 'v1.1.3-csv.1') {
    throw Error('Review the edition before release: ' + name);
  }
  await writeFile(new URL(name + '.json', output), body);
}
const raw = new URL('../android/app/build/generated/akhlaq-res/raw/', import.meta.url);
await mkdir(raw, {recursive:true});
await cp(new URL('../public/adhan.oga', import.meta.url), new URL('adhan.ogg', raw));
await mkdir(new URL('hadith/', output), {recursive:true});
for (const [path, {body}] of await loadHadithAssets()) await writeFile(new URL(path.slice(1), output), body);
console.log('Bundled reviewed Quran editions and attributed hadith library.');
