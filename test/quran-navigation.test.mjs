import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { adjacentReadingPage, findChapters, verseReference } from '../public/quran.js';

const { chapters } = JSON.parse(gunzipSync(await readFile(new URL('../data/quran.json.gz', import.meta.url))));

test('surah search accepts names, meanings, numbering and common transliteration separators', () => {
  for (const query of ['1', '١', '۱', 'surah 1', 'Fatiha', 'Al Faatiha', 'the opening']) {
    assert.deepEqual(findChapters(chapters, query).map(chapter => chapter.id), [1], query);
  }
  for (const query of ['baqarah', 'Baqara', 'SURAH AL-BAQARA', 'the cow', '٢']) {
    assert.deepEqual(findChapters(chapters, query).map(chapter => chapter.id), [2], query);
  }
  assert.deepEqual(findChapters(chapters, '114').map(chapter => chapter.id), [114]);
  for (const query of ['', ' ', '!', '0', '115', '2:255', 'no such surah']) assert.deepEqual(findChapters(chapters, query), [], query);
});

test('reader pages preserve all verses and cross surah boundaries without an out-of-range reference', () => {
  let ref = { chapter: 1, verse: 1 };
  const visited = [];
  while (ref) {
    visited.push(ref);
    ref = adjacentReadingPage(chapters, ref, 1);
  }
  assert.equal(visited.length, chapters.reduce((total, chapter) => total + Math.ceil(chapter.ayahs.length / 15), 0));
  assert.deepEqual(visited.at(-1), { chapter: 114, verse: 1 });
  for (let index = visited.length - 1; index >= 0; index--) {
    assert.deepEqual(adjacentReadingPage(chapters, visited[index], -1), visited[index - 1] ?? null);
  }
  assert.deepEqual(adjacentReadingPage(chapters, { chapter: 2, verse: 255 }, 1), { chapter: 2, verse: 256 });
  assert.deepEqual(adjacentReadingPage(chapters, { chapter: 2, verse: 286 }, 1), { chapter: 3, verse: 1 });
  assert.equal(adjacentReadingPage(chapters, { chapter: 114, verse: 7 }, 1), null);
  assert.equal(adjacentReadingPage(chapters, { chapter: 1, verse: 1 }, 0), null);
});

test('quick verse navigation validates local surah boundaries and Urdu/Arabic numerals', () => {
  for (const query of ['2:255', '2:٢٥٥', '2:۲۵۵']) assert.deepEqual(verseReference(query, chapters), { chapter: 2, verse: 255 });
  for (const query of ['1:8', '2:287', '2:-1', '2:2.5', '2:Infinity']) assert.equal(verseReference(query, chapters), null);
});
