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
    .toLocaleLowerCase().trim();
}
export function matchesHadith(entry, query, text) {
  const needle = normaliseSearch(query);
  if (!needle) return true;
  const numbered = /^(?:(bukhari|hadeethenc|hadithenc)\s*[:#]?\s*)?(\d+)$/.exec(needle);
  if (numbered) {
    const id = String(Number(numbered[2]));
    return numbered[1] === 'bukhari' ? String(entry.bukhari) === id
      : numbered[1] ? entry.id === id : entry.id === id || String(entry.bukhari) === id;
  }
  return needle.split(/\s+/).every(word => (text || '').includes(word));
}
export function hadithCitation(hadith, language, editions) {
  const record = hadith.translations[language];
  return ['HadeethEnc ' + hadith.id + ' · ' + editions[language].version,
    hadith.bukhari ? 'Sahih al-Bukhari ' + hadith.bukhari + ' (cross-reference)' : record.takhrij,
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
  let collection, catalog, content, preferences, loading;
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
    const last = catalog?.hadiths.find(h => h.id === reading.last);
    get('hadith-resume').hidden = !last;
    if (last) { get('hadith-resume').href = '#learn/hadith/' + last.id; get('hadith-resume').textContent = 'Continue reading: ' + (last.featured ? last.label : last.titles[preferences.language]); }
  }
  function rememberReading(id = reading.last) {
    reading = { size: get('hadith-size').value, arabic: get('hadith-arabic').checked, last: id };
    if (!save(readingKey, reading)) get('learn-status').textContent = 'Reading place could not be saved on this device.';
    applyReading();
  }
  get('hadith-size').addEventListener('change', () => rememberReading());
  get('hadith-arabic').addEventListener('change', () => { rememberReading(); for (const detail of document.querySelectorAll('.hadith-arabic')) detail.open = reading.arabic; });
  async function load() {
    if (collection) return true;
    if (loading) return loading;
    loading = (async () => {
      try {
        const responses = await Promise.all(['/hadith.json', '/learning-content.json', '/hadith-index.json'].map(url => fetch(url)));
        if (responses.some(response => !response.ok)) throw new Error('Unavailable content');
        [collection, content, catalog] = await Promise.all(responses.map(response => response.json()));
        preferences = cleanLearningPreferences(stored(key), catalog.hadiths, content.practices);
        for (const h of catalog.hadiths) searches.set(h.id, normaliseSearch([h.label, h.topic, ...Object.values(h.titles), ...(h.searchText || [])].join(' ')));
        topic.replaceChildren(new Option('All topics', ''), ...[...new Set(catalog.hadiths.map(h => h.topic).filter(Boolean))].sort().map(t => new Option(t, t)));
        applyReading();
        language.value = preferences.language;
        get('learning-notice').textContent = content.editorialNotice;
        get('learning-editions').textContent = Object.entries(collection.editions)
          .map(([lang, edition]) => (lang === 'en' ? 'English' : 'Urdu') + ' ' + edition.version + '\n' + edition.transcript).join('\n\n');
        get('learning-checked').textContent = 'Packaged ' + catalog.checkedOn + ' · ' + catalog.hadiths.length.toLocaleString() + ' publisher-graded sahih narrations attributed to Bukhari, including agreed-upon narrations. The 12 everyday selections also have separately checked Bukhari numbers. This is not a complete Bukhari edition.';
        get('learn-status').textContent = '';
        get('learn-retry').hidden = true;
        return true;
      } catch {
        collection = null;
        get('learn-status').textContent = 'Learning content could not load. Try again, or reopen the app.';
        get('daily-hadith-text').textContent = 'Learning content could not load. Open Learn to retry.';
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
    box.append(body, arabic);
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
    return box;
  }
  async function recordFor(entry) {
    const featured = collection.hadiths.find(h => h.id === entry.id);
    if (featured) return featured;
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
    const visible = catalog.hadiths.filter(h => (scope.value !== 'featured' || h.featured)
      && (!topic.value || h.topic === topic.value)
      && (!savedOnly.checked || preferences.saved.includes(h.id))
      && matchesHadith(h, needle, searches.get(h.id)));
    const chosen = section === 'hadith' ? catalog.hadiths.find(h => h.id === selected) : null;
    const readingMode = !!chosen;
    get('learn').dataset.reader = String(readingMode);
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
    get('learn-count').textContent = visible.length.toLocaleString() + ' of ' + catalog.hadiths.length.toLocaleString() + ' hadiths';
    get('hadith-saved-shortcut').textContent = 'Saved hadiths · ' + preferences.saved.length;
    get('hadith-saved-shortcut').setAttribute('aria-pressed', String(savedOnly.checked));
    const filters = [scope.value === 'featured' ? 'Everyday selection' : '', savedOnly.checked ? 'Saved only' : '', topic.value].filter(Boolean);
    get('learn-filters-label').textContent = filters.length ? 'Filters · ' + filters.join(' · ') : 'Filter hadiths';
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
      const title = node('span', h.featured ? h.label : h.titles[preferences.language]);
      if (!h.featured) { title.lang = preferences.language; title.dir = preferences.language === 'ur' ? 'rtl' : 'ltr'; }
      if (readingMode) {
        const heading = node('h3'); heading.id = 'hadith-reading-title'; heading.tabIndex = -1; heading.append(title); card.append(heading);
        const body = node('div', undefined, 'hadith-content'); card.append(body);
        let fetching = false;
        async function fill() {
          if (fetching) return;
          fetching = true; const lang = preferences.language;
          body.replaceChildren(node('p', 'Opening narration…', 'muted'));
          try {
            const record = await recordFor(h);
            if (!card.isConnected || lang !== preferences.language) return;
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
        open.append(title, node('span', (h.topic ? h.topic + ' · ' : '') + 'Read hadith →', 'hadith-meta'));
        open.addEventListener('click', () => { browseFocus = h.id; });
        card.append(open);
      }
      const button = node('button', preferences.saved.includes(h.id) ? 'Saved · remove' : 'Save hadith');
      button.type = 'button'; button.dataset.saveHadith = h.id;
      button.setAttribute('aria-pressed', String(preferences.saved.includes(h.id)));
      button.addEventListener('click', () => {
        const saved = preferences.saved.includes(h.id) ? preferences.saved.filter(id => id !== h.id) : [...preferences.saved, h.id];
        if (remember({ ...preferences, saved })) {
          if (savedOnly.checked && !readingMode) {
            renderHadiths();
            (get('hadith-list').querySelector('[data-save-hadith]') || get('learn-clear')).focus();
          } else {
            button.textContent = saved.includes(h.id) ? 'Saved · remove' : 'Save hadith';
            button.setAttribute('aria-pressed', String(saved.includes(h.id)));
            get('hadith-saved-shortcut').textContent = 'Saved hadiths · ' + saved.length;
          }
        }
      });
      card.append(button);
      return card;
    }));
  }
  get('hadith-back').addEventListener('click', () => { location.hash = '#learn/hadith'; });
  for (const [id, delta] of [['hadith-read-previous', -1], ['hadith-read-next', 1]]) get(id).addEventListener('click', () => {
    const index = readerEntries.findIndex(h => h.id === selected), next = readerEntries[index + delta];
    if (next) location.hash = '#learn/hadith/' + next.id;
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
    renderHadiths(); renderPractices(); renderStories();
    if (selected) {
      const item = get((section === 'stories' ? 'story-' : 'hadith-') + selected);
      if (item) item.scrollIntoView({ block: 'start' });
    }
  }
  async function refreshDaily() {
    if (!await load()) return;
    const hadith = collection.hadiths[dailyIndex(today(), collection.hadiths.length)];
    const record = hadith.translations[preferences.language];
    const text = get('daily-hadith-text'); text.textContent = record.hadith_text;
    text.lang = preferences.language; text.dir = preferences.language === 'ur' ? 'rtl' : 'ltr';
    get('daily-hadith-reference').textContent = 'Bukhari ' + hadith.bukhari + ' · HadeethEnc ' + collection.editions[preferences.language].version;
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
    if (!collection) return;
    if (remember({ ...preferences, language: language.value })) { applyReading(); renderHadiths(true); refreshDaily(); }
    else language.value = preferences.language;
  });
  function searchNow() { clearTimeout(searchTimer); if (collection) { selected = ''; currentPage = 0; get('hadith-route-status').textContent = ''; renderHadiths(); } }
  query.addEventListener('input', () => { clearTimeout(searchTimer); searchTimer = setTimeout(searchNow, 140); });
  for (const control of [scope, savedOnly, topic]) control.addEventListener('change', searchNow);
  function showResults() { searchNow(); query.blur(); const first = get('hadith-list').querySelector('[data-open-hadith]'); if (first) { first.focus(); first.scrollIntoView({block:'start'}); } }
  query.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); showResults(); } });
  get('hadith-search-go').addEventListener('click', showResults);
  function clearFilters() { clearTimeout(searchTimer); topic.value = ''; selected = ''; query.value = ''; scope.value = 'all'; currentPage = 0; savedOnly.checked = false; if (collection) renderHadiths(); query.focus(); }
  get('learn-clear').addEventListener('click', clearFilters);
  get('learn-reset').addEventListener('click', clearFilters);
  get('hadith-saved-shortcut').addEventListener('click', () => {
    if (!collection) return;
    topic.value = ''; selected = ''; query.value = ''; scope.value = 'all'; currentPage = 0; savedOnly.checked = !savedOnly.checked; renderHadiths();
  });
  for (const [id, delta] of [['hadith-previous', -1], ['hadith-next', 1]]) get(id).addEventListener('click', () => {
    selected = ''; currentPage += delta; renderHadiths();
    const first = get('hadith-list').querySelector('[data-open-hadith]');
    first?.focus(); first?.scrollIntoView({block:'start'});
  });
  get('learn-retry').addEventListener('click', async () => { await refreshDaily(); navigate('learn'); });
  return { refreshDaily, navigate };
}
