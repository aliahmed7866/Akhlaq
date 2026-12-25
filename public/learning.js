import { narrate } from './companion.js';
const get = id => document.getElementById(id);
export function dailyIndex(day, length) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !Number.isInteger(length) || length < 1) return 0;
  let hash = 0;
  for (const character of day) hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  return hash % length;
}
export function normaliseSearch(value) {
  return String(value).normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/ـ/g, '').replace(/ٱ/g, 'ا').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/ہ/g, 'ه')
    .replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) - (digit <= '٩' ? 0x660 : 0x6f0)))
    .toLowerCase().replace(/['‘’ʼ`]/g, '').replace(/\s+/g, ' ').trim();
}
function keywords(value) {
  return normaliseSearch(value).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}
export function parseHadithQuery(value) {
  const needle = normaliseSearch(value);
  const numbered = /^(?:(?:(?:sah[iī]h|صحیح)\s+)?(?:al[- ]?)?(bukhari|bukhaari|بخاری|البخاری|hadeethenc|hadithenc|id)\s*)?(?:no\.?\s*)?[:#]?\s*(\d+)$/.exec(needle);
  if (numbered) {
    const kind = !numbered[1] ? 'either' : /^(had|id)/.test(numbered[1]) ? 'id' : 'book';
    return {kind, number:String(Number(numbered[2]))};
  }
  const tokens = keywords(value).split(' ').filter(Boolean);
  return {tokens, invalid:!!needle && !tokens.length};
}
function match(entry, query, text) {
  if (query.invalid) return false;
  if (query.number) return (query.kind !== 'id' && String(entry.bukhari) === query.number) ||
    (query.kind !== 'book' && entry.id === query.number);
  return query.tokens.every(word => text.includes(word));
}
export function matchesHadith(entry, query, text) {
  return match(entry, parseHadithQuery(query), keywords(text || ''));
}
export function buildSearchText(h) {
  return keywords([h.label, h.topic, h.collection, ...(h.topics || []), ...Object.values(h.titles),
    ...(h.searchText || []), h.urduArabic || '', h.urduTitleArabic || ''].join(' '));
}
export function filterLibrary(entries, searches, filters) {
  const query = parseHadithQuery(filters.query);
  const results = entries.filter(h =>
    (filters.scope !== 'featured' || h.featured) && (filters.scope !== 'numbered' || h.bukhari) &&
    (!filters.topic || h.topics.includes(filters.topic)) &&
    (!filters.attribution || h.attribution === filters.attribution) &&
    (!filters.saved || filters.saved.has(h.id)) && match(h, query, searches.get(h.id)));
  if (filters.order === 'book') results.sort((a,b) => (a.bukhari || Infinity) - (b.bukhari || Infinity) || a.id - b.id);
  if (filters.order === 'id') results.sort((a,b) => a.id - b.id);
  if (filters.order === 'title') {
    const sort = new Intl.Collator(filters.language);
    results.sort((a,b) => sort.compare(displayTitle(a, filters.language), displayTitle(b, filters.language)));
  }
  return results;
}
function displayTitle(entry, lang) {
  return lang === 'ur' ? entry.titles.ur : entry.label || entry.titles.en;
}
function sourceNote(id) {
  return ({
    '10883': 'The English edition attributes this report to Bukhari. The Urdu edition lists Bukhari and Muslim. Bukhari 750 is the parallel checked here.',
    '5346': 'Bukhari 6021 is the report from Jabir. HadeethEnc also cites a parallel report from Hudhayfah in Muslim.',
    '4182': 'Bukhari 5971 covers the first report. HadeethEnc attributes the additional wording to Muslim.',
    '5931': 'The English publisher file repeats a word in this report. Its wording is preserved here.',
    '66392': 'The English publisher file includes a typographical error. Its wording is preserved here.'
  })[id];
}
export function hadithCitation(hadith, language, editions) {
  const record = hadith.translations[language];
  return ['HadeethEnc ' + hadith.id + ' · ' + editions[language].version,
    record.takhrij,
    ...(hadith.bukhari ? ['Sahih al-Bukhari ' + hadith.bukhari + ' (cross-reference)'] : []),
    ...(sourceNote(hadith.id) ? [sourceNote(hadith.id)] : []),
    'Publisher grade: ' + record.grade, record.link,
    ...(hadith.bukhari ? ['https://sunnah.com/bukhari:' + hadith.bukhari] : [])].join('\n');
}
export function cleanLearningPreferences(value, hadiths, practices) {
  return {
    language: value?.language === 'ur' ? 'ur' : 'en',
    saved: [...new Set(Array.isArray(value?.saved) ? value.saved : [])].filter(id => hadiths.some(h => h.id === id)),
    routine: practices.some(p => p.id === value?.routine) ? value.routine : '',
  };
}
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function link(text, href, external = false) {
  const element = node('a', text, 'small-button');
  element.href = href;
  if (external) { element.target = '_blank'; element.rel = 'noopener noreferrer'; }
  return element;
}
function disclosure(title, text, language) {
  const details = node('details');
  const body = node('p', text, 'source-text');
  if (language) { body.lang = language; body.dir = language === 'en' ? 'ltr' : 'rtl'; }
  details.append(node('summary', title), body);
  return details;
}

export function setupLearning({ stored, save, today }) {
  const key = 'akhlaq.learning.preferences.v1';
  let collection, catalog, content, preferences, loading, dailyLoading;
  const byId = new Map();
  const order = get('hadith-order'), attribution = get('hadith-attribution');
  const jump = get('hadith-jump'), drawer = get('learn-filters');
  const browse = get('browse-topics'), topicGrid = get('topic-grid');
  let currentPage = 0, searchTimer;
  const readingKey = 'akhlaq.hadith.reading.v1';
  const savedReading = stored(readingKey);
  let reading = { size: ['standard','large','extra'].includes(savedReading?.size) ? savedReading.size : 'standard', arabic: savedReading?.arabic === true, last: typeof savedReading?.last === 'string' ? savedReading.last : '' };
  const topic = get('hadith-topic');
  const pageSize = 20, chunks = new Map(), pendingChunks = new Map(), searches = new Map();
  let section = 'hadith', selected = '', lastRoute = '', browseFocus = '';
  let readerEntries = [];
  const language = get('hadith-language');
  const query = get('learn-query');
  const scope = get('learn-scope');
  const savedOnly = get('learn-saved-only');
  function remember(next) {
    if (!save(key, next)) {
      get('learn-status').textContent = 'Your device could not save this change. Free some storage and try again.';
      return false;
    }
    preferences = next;
    get('learn-status').textContent = 'Saved on this device.';
    return true;
  }
  function applyReading() {
    get('hadith-size').value = reading.size; get('hadith-arabic').checked = reading.arabic;
    get('hadith-list').dataset.size = reading.size;
    const last = byId.get(reading.last);
    get('hadith-resume').hidden = !last;
    if (last) {
      const resume = get('hadith-resume');
      resume.href = '#learn/hadith/' + last.id;
      const label = node('bdi', displayTitle(last, preferences.language));
      label.lang = preferences.language;
      resume.replaceChildren(node('strong', 'Continue reading'), label);
    }
  }
  function rememberReading(id = reading.last) {
    reading = { size: get('hadith-size').value, arabic: get('hadith-arabic').checked, last: id };
    if (!save(readingKey, reading)) get('learn-status').textContent = 'Reading place could not be saved on this device.';
    applyReading();
  }
  get('hadith-size').addEventListener('change', () => rememberReading());
  get('hadith-arabic').addEventListener('change', () => { rememberReading(); for (const detail of document.querySelectorAll('.hadith-arabic')) detail.open = reading.arabic; });
  async function json(url) {
    const response = await fetch(url);
    if (!response.ok) throw Error('Cannot load ' + url);
    return response.json();
  }
  // Today only needs the twelve selected reports, not the full search index.
  async function loadDaily() {
    if (collection) return true;
    if (dailyLoading) return dailyLoading;
    dailyLoading = Promise.all([json('/hadith.json'),json('/learning-content.json')]).then(([a,b]) => {
      if (!a.hadiths?.length || !b.practices?.length) throw Error('Missing selections');
      collection = a; content = b;
      preferences = cleanLearningPreferences(stored(key), [], content.practices);
      return true;
    }).catch(() => {
      get('daily-hadith-text').textContent = 'Daily reading unavailable. Open Learn to try again.';
      get('learn-retry').hidden = false;
      return false;
    }).finally(() => { dailyLoading = null; });
    return dailyLoading;
  }
  async function load() {
    if (catalog) return true;
    if (loading) return loading;
    loading = (async () => {
      try {
        if (!await loadDaily()) throw Error('Unavailable selections');
        const index = await json('/hadith-index.json');
        const counts = new Map(index.topics.map(name => [name,0]));
        for (const h of index.hadiths) {
          byId.set(h.id,h);
          searches.set(h.id,buildSearchText(h));
          for (const name of h.topics) counts.set(name,counts.get(name) + 1);
          delete h.searchText;
          delete h.urduArabic;
        }
        preferences = cleanLearningPreferences(stored(key), index.hadiths, content.practices);
        topic.replaceChildren(new Option('All topics', ''), ...index.topics.map(name => new Option(name + ' · ' + counts.get(name),name)));
        get('topic-cards').replaceChildren(...index.topics.map(name => {
          const button = node('button');
          button.type = 'button'; button.dataset.topic = name;
          button.append(node('span',name),node('span',String(counts.get(name))));
          button.onclick = () => {
            reset();
            topic.value = name;
            toggleTopics(false); searchNow(); browse.focus({preventScroll:true});
            get('hadith-browse').scrollIntoView({block:'start'});
          };
          return button;
        }));
        catalog = index;
        applyReading();
        language.value = preferences.language;
        get('learning-notice').textContent = content.editorialNotice;
        get('learning-editions').textContent = Object.entries(collection.editions)
          .map(([lang, edition]) => (lang === 'en' ? 'English' : 'Urdu') + ' ' + edition.version + '\n' + edition.transcript).join('\n\n');
        get('learning-checked').textContent = 'Reviewed 25 December 2026 · 1,018 HadeethEnc records. Both editions grade each report sahih. This selection includes 48 checked Bukhari cross-references and covers part of the collection.';
        get('learn-status').textContent = '';
        get('learn-retry').hidden = true;
        return true;
      } catch {
        catalog = null; byId.clear(); searches.clear();
        get('learn-status').textContent = 'Learning content could not load. Try again, or reopen the app.';

        get('learn-retry').hidden = false;
        return false;
      } finally { loading = null; }
    })();
    return loading;
  }
  function sourceDetails(hadith) {
    const record = hadith.translations[preferences.language];
    const box = node('div', undefined, 'hadith-body');
    const body = node('p', record.hadith_text, 'source-text hadith-translation');
    body.lang = preferences.language;
    body.dir = preferences.language === 'ur' ? 'rtl' : 'ltr';
    const arabic = disclosure('Arabic text', record.hadith_text_ar, 'ar');
    arabic.className = 'hadith-arabic'; arabic.open = reading.arabic; arabic.querySelector('p').classList.add('hadith-arabic-text');
    const warning = sourceNote(hadith.id);
    if (warning && (preferences.language === 'en' || ['10883','5346','4182'].includes(hadith.id))) box.append(node('p', warning, 'edition-note'));
    if (reading.arabic) box.append(arabic,body); else box.append(body,arabic);
    if (hadith.urduArabicDifferent) arabic.append(node('p', 'Arabic wording follows the chosen publisher edition. The two editions differ.', 'muted'));
    const explanation = node('details');
    explanation.append(node('summary', 'Publisher explanation'));
    const translated = node('p', record.explanation || 'No explanation supplied in this language edition.', 'source-text');
    if (record.explanation) { translated.lang = preferences.language; translated.dir = preferences.language === 'ur' ? 'rtl' : 'ltr'; }
    explanation.append(translated);
    if (record.benefits) {
      explanation.append(node('h4', 'Publisher benefits'));
      const benefits = node('p', record.benefits, 'source-text');
      benefits.lang = preferences.language; benefits.dir = preferences.language === 'ur' ? 'rtl' : 'ltr';
      explanation.append(benefits);
    }
    if (record.explanation_ar) explanation.append(disclosure('Arabic explanation', record.explanation_ar, 'ar'));
    if (record.benefits_ar) explanation.append(disclosure('Arabic benefits', record.benefits_ar, 'ar'));
    box.append(explanation);
    const sources = node('details', undefined, 'hadith-sources');
    sources.append(node('summary', 'Sources & reference'));
    const citation = hadithCitation(hadith, preferences.language, collection.editions);
    const facts = node('dl');
    for (const [label, value] of [
      ['Publisher', 'HadeethEnc · ' + collection.editions[preferences.language].version],
      ['Publisher ID', hadith.id + ' (not a Bukhari number)'],
      ['Publisher grading', record.grade], ['Collection attribution', record.takhrij],
      ...(hadith.bukhari ? [['Checked reference', 'Sahih al-Bukhari ' + hadith.bukhari]] : []),
    ]) facts.append(node('dt', label), node('dd', value));
    const refs = node('div', undefined, 'reader-actions');
    refs.append(link('Publisher source ↗', record.link, true));
    if (hadith.bukhari) refs.append(link('Bukhari ' + hadith.bukhari + ' ↗', 'https://sunnah.com/bukhari:' + hadith.bukhari, true));
    sources.append(facts, refs, node('p', (hadith.bukhari ? 'Numbered reference cross-checked. ' : 'No numbered Bukhari reference has been inferred. ') + 'Publisher wording may include parallel narrations. Reference numbers can differ between editions.', 'muted'));
    if (hadith.id === '10883') sources.append(node('p',sourceNote(hadith.id),'muted'));
    const copyStatus = node('p', '', 'hadith-copy-status'); copyStatus.setAttribute('role', 'status');
    function copyButton(label, text) {
      const button = node('button', label); button.type = 'button';
      button.onclick = async () => {
        try {
          if (window.AkhlaqNative?.copyText) window.AkhlaqNative.copyText(text);
          else await navigator.clipboard.writeText(text);
          copyStatus.textContent = label === 'Copy reference' ? 'Reference copied.' : 'Narration and source copied.';
        } catch { copyStatus.textContent = 'Could not copy. Long-press the text to select it.'; }
      };
      return button;
    }
    sources.append(copyButton('Copy reference', citation), link('Report a source issue ↗', 'https://hadeethenc.com/en/home/contact', true));
    const actions = node('div', undefined, 'reader-actions');
    actions.append(copyButton('Copy text & source', record.hadith_text + '\n\n' + citation));
    box.append(sources, actions, copyStatus);
    const explore = node('div', undefined, 'reader-topics');
    const buttons = node('div', undefined, 'reader-actions');
    explore.append(node('p','More in these topics'),buttons);
    for (const name of hadith.topics) {
      const button = node('button',name);
      button.type = 'button';
      button.addEventListener('click', () => {
        reset();
        topic.value = name;
        browseFocus = '';
        location.replace('#learn/hadith');
      });
      buttons.append(button);
    }
    box.append(explore);
    for (const id of hadith.related || []) {
      const a = link('Related reading · HadeethEnc ' + id, '#learn/hadith/' + id);
      a.classList.add('related-link');
      box.append(a);
    }
    return box;
  }
  async function recordFor(entry) {
    const featured = collection.hadiths.find(h => h.id === entry.id);
    if (featured) return {...entry,...featured};
    if (!chunks.has(entry.chunk)) {
      if (!pendingChunks.has(entry.chunk)) pendingChunks.set(entry.chunk, (async () => {
        const response = await fetch('/hadith/' + entry.chunk + '.json');
        if (!response.ok) throw Error('Unavailable');
        const data = await response.json();
        if (data.schema !== 1 || !Array.isArray(data.hadiths)) throw Error('Invalid content');
        chunks.set(entry.chunk, data.hadiths);
        if (chunks.size > 4) chunks.delete(chunks.keys().next().value);
        return data.hadiths;
      })().finally(() => pendingChunks.delete(entry.chunk)));
      const rows = await pendingChunks.get(entry.chunk);
      const row = rows.find(h => h.id === entry.id);
      if (!row) throw Error('Missing narration');
      return {...entry, ...row};
    }
    const row = chunks.get(entry.chunk).find(h => h.id === entry.id);
    if (!row) throw Error('Missing narration');
    return {...entry, ...row};
  }
  function renderHadiths() {
    const needle = normaliseSearch(query.value);
    const visible = filterLibrary(catalog.hadiths, searches, {query:needle, scope:scope.value, topic:topic.value,
      attribution:attribution.value, order:order.value, language:preferences.language,
      saved:savedOnly.checked ? new Set(preferences.saved) : null});
    const chosen = section === 'hadith' ? byId.get(selected) : null;
    const readingMode = !!chosen;
    get('learn').dataset.reader = String(readingMode);
    get('learn').dataset.section = section;
    get('hadith-browse').hidden = readingMode;
    get('hadith-intro').hidden = readingMode;
    get('hadith-reader-top').hidden = !readingMode;
    get('hadith-reader-next').hidden = !readingMode;
    readerEntries = visible.some(h => h.id === selected) ? visible : catalog.hadiths;
    const readerIndex = readerEntries.findIndex(h => h.id === selected);
    get('hadith-reader-position').textContent = readingMode ? (readerIndex + 1) + ' of ' + readerEntries.length.toLocaleString() : '';
    get('hadith-read-previous').disabled = readerIndex <= 0;
    get('hadith-read-next').disabled = readerIndex < 0 || readerIndex >= readerEntries.length - 1;
    const pages = Math.max(1, Math.ceil(visible.length / pageSize));
    currentPage = Math.max(0, Math.min(currentPage, pages - 1));
    get('learn-count').textContent = visible.length.toLocaleString('en-GB') + ' of ' + catalog.hadiths.length.toLocaleString('en-GB') + ' hadiths';
    get('hadith-saved-shortcut').textContent = 'Saved · ' + preferences.saved.length;
    get('hadith-saved-shortcut').setAttribute('aria-pressed', String(savedOnly.checked));
    const filters = [scope.value === 'featured' ? 'Everyday selection' : scope.value === 'numbered' ? 'Numbered references' : '',
      savedOnly.checked ? 'Saved only' : '', topic.value, attribution.value ? attribution.selectedOptions[0].text : '',
      order.value ? order.selectedOptions[0].text : ''].filter(Boolean);
    get('active-filters').hidden = !needle && !filters.length;
    get('active-filters').firstElementChild.textContent = filters.join(' · ') || (needle ? 'Search results' : '');
    get('learn-filters-label').textContent = filters.length ? 'Filters · ' + filters.length : 'Filters';
    get('empty-label').textContent = savedOnly.checked && !preferences.saved.length ? 'No saved hadiths yet. Tap a bookmark beside a narration to save it.' :
      parseHadithQuery(query.value).kind === 'book' ? 'No match in the 48 checked Bukhari references with these filters. Try a word from the report.' :
      'No matching hadiths. Try another phrase or clear your filters.';
    get('jump-label').hidden = pages <= 1;
    if (jump.length !== pages) jump.replaceChildren(...Array.from({length:pages},(_,i) => new Option('Page '+(i+1),String(i))));
    jump.value = String(currentPage);
    for (const card of get('topic-cards').children) card.setAttribute('aria-pressed',String(card.dataset.topic === topic.value));
    get('learn-empty').hidden = visible.length !== 0;
    get('hadith-pagination').hidden = readingMode || pages <= 1;
    get('hadith-page').textContent = 'Page ' + (currentPage + 1) + ' of ' + pages;
    get('hadith-previous').disabled = currentPage === 0;
    get('hadith-next').disabled = currentPage + 1 === pages;
    get('learn-reset').hidden = !needle && !filters.length;
    const rows = chosen ? [chosen] : visible.slice(currentPage * pageSize, (currentPage + 1) * pageSize);
    get('hadith-list').replaceChildren(...rows.map(h => {
      const card = node('article', undefined, 'learning-card' + (readingMode ? ' hadith-reader-card' : ''));
      card.id = 'hadith-' + h.id;
      const title = node('span', displayTitle(h, preferences.language));
      title.lang = preferences.language; title.dir = preferences.language === 'ur' ? 'rtl' : 'ltr';
      const refText = 'HadeethEnc ' + h.id + (h.bukhari ? ' · Bukhari ' + h.bukhari : '');
      if (readingMode) {
        card.append(node('div',h.topics[0], 'eyebrow'));
        const heading = node('h3'); heading.id = 'hadith-reading-title'; heading.tabIndex = -1; heading.append(title); card.append(heading);
        card.append(node('div', refText + (h.bukhari ? ' · Cross-reference' : ' · ' + h.collection), 'hadith-line'));
        const body = node('div', undefined, 'hadith-content'); card.append(body);
        let fetching = false;
        async function fill() {
          if (fetching) return;
          fetching = true; const lang = preferences.language;
          body.replaceChildren(node('p', 'Opening narration…', 'muted'));
          try {
            const record = await recordFor(h);
            if (!card.isConnected || lang !== preferences.language) return;
            record.urduArabicDifferent = record.translations.en.hadith_text_ar !== record.translations.ur.hadith_text_ar;
            body.replaceChildren(sourceDetails(record)); rememberReading(h.id);
          } catch {
            if (!card.isConnected || lang !== preferences.language) return;
            const retry = node('button', 'Retry narration'); retry.type = 'button'; retry.onclick = fill;
            body.replaceChildren(node('p', 'This narration could not open. Try again.', 'muted'), retry);
          } finally { fetching = false; }
        }
        queueMicrotask(fill);
      } else {
        const open = link('', '#learn/hadith/' + h.id); open.className = 'hadith-open-link'; open.dataset.openHadith = h.id;
        open.append(node('span', topic.value || h.topics[0], 'hadith-tag'),title,node('span',refText,'hadith-meta'));
        open.addEventListener('click', event => {
          if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          browseFocus = h.id;
          const previous = location.href;
          history.pushState({akhlaqResults:true}, '', open.href);
          dispatchEvent(new HashChangeEvent('hashchange', {oldURL:previous,newURL:location.href}));
        });
        card.append(open);
      }
      const button = node('button',undefined,'save-report');
      button.type = 'button'; button.dataset.saveHadith = h.id;
      const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
      icon.setAttribute('viewBox','0 0 24 24'); icon.setAttribute('aria-hidden','true');
      const path = document.createElementNS(icon.namespaceURI,'path');
      path.setAttribute('d','M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z');
      icon.append(path); button.append(icon);
      function mark(saved) {
        button.setAttribute('aria-pressed', String(saved));
        button.title = saved ? 'Remove saved hadith' : 'Save hadith';
        button.setAttribute('aria-label',button.title + ' · HadeethEnc ' + h.id);
      }
      mark(preferences.saved.includes(h.id));
      button.addEventListener('click', () => {
        const saved = preferences.saved.includes(h.id) ? preferences.saved.filter(id => id !== h.id) : [...preferences.saved, h.id];
        if (remember({ ...preferences, saved })) {
          if (savedOnly.checked && !readingMode) {
            renderHadiths();
            (get('hadith-list').querySelector('[data-save-hadith]') || get('learn-clear')).focus();
          } else {
            mark(saved.includes(h.id));
            get('hadith-saved-shortcut').textContent = 'Saved · ' + saved.length;
          }
        }
      });
      card.append(button);
      return card;
    }));
  }
  get('hadith-back').addEventListener('click', () => {
    if (history.state?.akhlaqResults) history.back();
    else location.replace('#learn/hadith');
  });
  for (const [id, delta] of [['hadith-read-previous', -1], ['hadith-read-next', 1]]) get(id).addEventListener('click', () => {
    const index = readerEntries.findIndex(h => h.id === selected), next = readerEntries[index + delta];
    if (next) {
      const previous = location.href;
      history.replaceState(history.state, '', '#learn/hadith/' + next.id);
      dispatchEvent(new HashChangeEvent('hashchange', {oldURL:previous,newURL:location.href}));
    }
  });
  function renderPractices() {
    get('practice-ideas').replaceChildren(...content.practices.map(p => {
      const card = node('article', undefined, 'learning-card');
      card.append(node('h3', p.title), node('p', p.cue, 'eyebrow'), node('p', p.action));
      const actions = node('div', undefined, 'reader-actions');
      const choose = node('button', preferences.routine === p.id ? 'Your routine' : 'Choose this routine');
      choose.type = 'button'; choose.dataset.routine = p.id; choose.setAttribute('aria-pressed', String(preferences.routine === p.id));
      choose.addEventListener('click', () => {
        if (remember({ ...preferences, routine: preferences.routine === p.id ? '' : p.id })) {
          renderPractices(); refreshDaily();
          get('practice-ideas').querySelector('[data-routine="' + p.id + '"]')?.focus();
        }
      });
      actions.append(link('Read the evidence', '#learn/hadith/' + p.hadith), choose);
      card.append(actions);
      return card;
    }));
  }
  function renderStories() {
    get('prophet-stories').replaceChildren(...content.stories.map(story => {
      const detail = node('details', undefined, 'learning-card'); detail.id = 'story-' + story.id;
      detail.open = selected === story.id;
      const summary = node('summary'); summary.append(node('span', story.name), node('span', story.title, 'muted'));
      detail.append(summary, node('p', 'Quran-based summary · English', 'eyebrow'));
      for (const part of story.parts) {
        detail.append(node('p', part.text));
        const citations = node('details', undefined, 'story-sources'); citations.append(node('summary', 'Sources for this passage'));
        for (const ref of part.references) citations.append(link('Read Quran ' + ref.chapter + ':' + ref.from + '–' + ref.to, '#quran/' + ref.chapter + ':' + ref.from));
        detail.append(citations);
      }
      detail.append(node('p', 'Personal reflection: ' + story.reflection, 'reflection-prompt'));
      const listen = node('button', 'Listen to this story'); listen.type = 'button'; listen.addEventListener('click', () => narrate(story.name + ': ' + story.title, story.parts.map(p => p.text).join('\n\n'), 'story-' + story.id)); detail.append(listen, link('Write a reflection', '#practice'));
      return detail;
    }));
  }
  function render() {
    for (const name of ['hadith', 'practices', 'stories']) {
      get('learn-' + name).hidden = section !== name;
      const anchor = document.querySelector('[data-learn="' + name + '"]');
      if (section === name) anchor.setAttribute('aria-current', 'page'); else anchor.removeAttribute('aria-current');
    }
    renderHadiths();
    if (section === 'practices') renderPractices();
    if (section === 'stories') renderStories();
    if (selected) {
      const item = get((section === 'stories' ? 'story-' : 'hadith-') + selected);
      if (item) item.scrollIntoView({ block: 'start' });
    }
  }
  async function refreshDaily() {
    if (!await loadDaily()) return;
    const hadith = collection.hadiths[dailyIndex(today(), collection.hadiths.length)];
    const record = hadith.translations[preferences.language];
    const text = get('daily-hadith-text'); text.textContent = record.hadith_text;
    text.lang = preferences.language; text.dir = preferences.language === 'ur' ? 'rtl' : 'ltr';
    get('daily-hadith-reference').textContent = 'Bukhari ' + hadith.bukhari + ' (cross-reference) · HadeethEnc ' + hadith.id + ' · ' + collection.editions[preferences.language].version;
    get('daily-hadith-source').href = record.link;
    get('daily-hadith-open').href = '#learn/hadith/' + hadith.id;
    const practice = content.practices.find(p => p.id === preferences.routine) || content.practices[dailyIndex(today(), content.practices.length)];
    get('daily-practice-label').textContent = preferences.routine ? 'Your chosen routine' : 'One small practice to try';
    get('daily-practice-title').textContent = practice.title;
    get('daily-practice-cue').textContent = practice.cue;
    get('daily-practice-action').textContent = practice.action;
    get('daily-practice-open').href = practice.route; get('daily-practice-open').textContent = practice.button;
    get('daily-practice-evidence').href = '#learn/hadith/' + practice.hadith;
  }
  async function navigate(page) {
    clearTimeout(searchTimer);
    if (page !== 'learn' || !await load()) return;
    if (location.hash.slice(1).split('/')[0] !== 'learn') return;
    const [, requested, id = ''] = location.hash.slice(1).split('/');
    section = ['hadith', 'practices', 'stories'].includes(requested) ? requested : 'hadith';
    selected = id;
    const found = !id || (section === 'stories' ? content.stories : catalog.hadiths).some(item => item.id === id);
    get('hadith-route-status').textContent = found ? '' : 'That narration is not in the offline collection. Browse or search below.';
    if (lastRoute !== location.hash) get('learn-status').textContent = '';
    render();
    if (lastRoute !== location.hash) {
      const target = selected ? (section === 'stories' ? get('story-' + selected)?.querySelector('summary') : get('hadith-reading-title')) : (section === 'hadith' && browseFocus ? get('hadith-' + browseFocus)?.querySelector('[data-open-hadith]') : null) || get('learn-' + section).querySelector('h2');
      if (target) {
        if (!['SUMMARY', 'A'].includes(target.tagName)) target.tabIndex = -1;
        target.focus({ preventScroll: true });
        if (selected && section === 'hadith') get('learn').scrollIntoView({block:'start'});
        else if (lastRoute) target.scrollIntoView({ block: 'start' });
      }
      lastRoute = location.hash;
    }
  }
  language.addEventListener('change', () => {
    if (!catalog) return;
    if (remember({ ...preferences, language: language.value })) { applyReading(); renderHadiths(); refreshDaily(); }
    else language.value = preferences.language;
  });
  function searchNow() { clearTimeout(searchTimer); if (catalog) { selected = ''; currentPage = 0; get('hadith-route-status').textContent = ''; renderHadiths(); } }
  query.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(searchNow, 140); });
  for (const control of [scope, savedOnly, topic, attribution, order]) control.addEventListener('change', searchNow);
  function showResults() { searchNow(); query.blur(); const first = get('hadith-list').querySelector('[data-open-hadith]'); if (first) { first.focus(); first.scrollIntoView({block:'start'}); } }
  query.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); showResults(); } });
  get('hadith-search-go').addEventListener('click', showResults);
  function toggleTopics(open) {
    topicGrid.hidden = !open; browse.setAttribute('aria-expanded',String(open));
    if (open) drawer.open = false;
  }
  browse.onclick = () => toggleTopics(topicGrid.hidden);
  drawer.ontoggle = () => { if (drawer.open) toggleTopics(false); };
  get('apply-filters').onclick = () => { drawer.open = false; showResults(); };
  function reset() {
    clearTimeout(searchTimer); topic.value = ''; selected = ''; query.value = ''; scope.value = 'all';
    currentPage = 0; savedOnly.checked = false; order.value = ''; attribution.value = '';
    get('hadith-route-status').textContent = ''; drawer.open = false; toggleTopics(false);
  }
  function clearFilters() { reset(); if (catalog) renderHadiths(); query.focus(); }
  get('learn-clear').addEventListener('click', clearFilters);
  get('learn-reset').addEventListener('click', clearFilters);
  get('hadith-saved-shortcut').addEventListener('click', () => {
    if (!catalog) return;
    const showSaved = !savedOnly.checked;
    reset(); savedOnly.checked = showSaved; renderHadiths();
  });
  function goPage(index) {
    if (!catalog) return;
    selected = ''; currentPage = index; renderHadiths();
    const first = get('hadith-list').querySelector('[data-open-hadith]');
    first?.focus(); first?.scrollIntoView({block:'start'});
  }
  jump.onchange = () => goPage(Number(jump.value));
  get('hadith-previous').onclick = () => goPage(currentPage - 1);
  get('hadith-next').onclick = () => goPage(currentPage + 1);
  get('learn-retry').addEventListener('click', async () => { await refreshDaily(); navigate('learn'); });
  return { refreshDaily, navigate };
}
