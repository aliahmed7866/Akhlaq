// Navigation and home preferences work entirely on the device.
export const destinations = [
  { title: 'Prayer times', detail: 'Today’s timetable and your prayer log', href: '#home', group: 'Daily', words: 'salah namaz fajr dhuhr asr maghrib isha schedule' },
  { title: 'Quran', detail: 'Read, search, save verses and listen', href: '#quran', group: 'Daily', words: 'surah ayah arabic english urdu audio recitation bookmarks' },
  { title: 'Find Qibla', detail: 'Direction, live compass and alignment', href: '#qibla', group: 'Daily', words: 'kaaba makkah direction compass' },
  { title: 'Dhikr counter', detail: 'A quiet moment with a personal target', href: '#dhikr', group: 'Daily', words: 'tasbih tasbeeh count remembrance' },
  { title: 'Daily practice', detail: 'Prayer log, habits and private reflections', href: '#practice', group: 'Daily', words: 'journal diary history progress habit reflection' },
  { title: 'Hadith library', detail: 'Browse 23 topics or search in three languages', href: '#learn/hadith', group: 'Learn', words: 'bukhari muslim hadeeth ahadith hadiths sunnah saved narration reference arabic urdu english hadeethenc index' },
  { title: 'Quranic duas', detail: 'Supplications with their Quran references', href: '#essentials/duas', group: 'Learn', words: 'dua supplication forgiveness parents' },
  { title: 'Stories of the Prophets', detail: 'Brief readings with cited verses', href: '#learn/stories', group: 'Learn', words: 'story prophet history' },
  { title: 'Choose a daily routine', detail: 'Connect a small action to your day', href: '#learn/practices', group: 'Learn', words: 'routine kindness practice habit' },
  { title: 'Six kalimat', detail: 'Traditional texts to read and practise', href: '#essentials/kalimat', group: 'Learn', words: 'kalima kalimah shahada' },
  { title: 'Five pillars', detail: 'An introduction with source references', href: '#essentials/pillars', group: 'Learn', words: 'islam zakat hajj fasting shahada' },
  { title: 'Islamic calendar', detail: 'Estimated Hijri dates and private notes', href: '#essentials/calendar', group: 'Daily', words: 'ramadan eid hijri date events note' },
  { title: 'Location & prayer settings', detail: 'Location access, method and Asr convention', href: '#settings', group: 'Settings', words: 'gps mosque time timezone hanafi adjustment' },
  { title: 'Prayer alerts & adhan', detail: 'Choose prayers, sound and advance reminders', href: '#settings/reminders', group: 'Settings', words: 'notification alarm azan athan reminder sound' },
  { title: 'Reading comfort', detail: 'Day or night appearance and larger text', href: '#settings/appearance', group: 'Settings', words: 'theme light dark font size accessibility' },
  { title: 'Practice backup', detail: 'Export or restore prayer logs and reflections', href: '#settings/backup', group: 'Settings', words: 'transfer import export restore data json' },
  { title: 'Personalise Today', detail: 'Choose the daily cards you want to see', href: '#settings/today', group: 'Settings', words: 'home dashboard customise customize hide cards' },
];
export function findDestinations(query) {
  const words = String(query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return destinations.filter(item => words.every(word => `${item.title} ${item.detail} ${item.group} ${item.words}`.toLocaleLowerCase().includes(word)));
}
const homeCards = ['verse', 'practice', 'hadith', 'calendar'];
export function cleanHomePreferences(value) {
  return Object.fromEntries(homeCards.map(key => [key, value?.[key] !== false]));
}
export function setupDashboard({ stored, save, navigate }) {
  const get = id => document.getElementById(id);
  const dialog = get('explore-dialog'), query = get('explore-query');
  const key = 'akhlaq.home.v1';
  let preferences = cleanHomePreferences(stored(key));
  function refresh() {
    const page = document.body.dataset.page;
    for (const card of document.querySelectorAll('[data-home-card]')) card.hidden = page !== 'home' || !preferences[card.dataset.homeCard];
    for (const input of document.querySelectorAll('[data-home-toggle]')) input.checked = preferences[input.dataset.homeToggle];
  }
  function render() {
    const matches = findDestinations(query.value);
    get('explore-count').textContent = query.value.trim() ? `${matches.length} ${matches.length === 1 ? 'tool' : 'tools'} found` : 'Your everyday tools, in one place';
    get('explore-empty').hidden = matches.length > 0;
    get('explore-results').replaceChildren(...matches.map(item => {
      const link = document.createElement('a'); link.href = item.href; link.className = 'explore-result';
      const title = document.createElement('strong'); title.textContent = item.title;
      const detail = document.createElement('span'); detail.textContent = item.detail;
      const group = document.createElement('small'); group.textContent = item.group;
      link.append(group, title, detail);
      link.addEventListener('click', event => {
        event.preventDefault(); dialog.close();
        if (location.hash === item.href) navigate(); else location.hash = item.href;
      });
      return link;
    }));
  }
  get('open-explore').addEventListener('click', () => { query.value = ''; render(); dialog.showModal(); get('close-explore').focus(); });
  get('close-explore').addEventListener('click', () => dialog.close());
  query.addEventListener('input', render);
  get('clear-explore').addEventListener('click', () => { query.value = ''; render(); query.focus(); });
  get('today-preferences').addEventListener('change', event => {
    const name = event.target.dataset.homeToggle;
    if (!homeCards.includes(name)) return;
    const next = { ...preferences, [name]: event.target.checked };
    if (save(key, next)) {
      preferences = next;
      get('today-preferences-status').textContent = 'Today updated. Your tools are always available in Explore.';
    } else get('today-preferences-status').textContent = 'Could not save your choice. Free some device storage and try again.';
    refresh();
  });
  window.addEventListener('storage', event => { if (event.key === key || event.key === null) { preferences = cleanHomePreferences(stored(key)); refresh(); } });
  return { refresh };
}
