import { downloadFile } from './calendar.js';

const prefix = 'akhlaq.practice.v1.';
const counters = ['subhanallah', 'alhamdulillah', 'allahu-akbar', 'astaghfirullah', 'tahlil', 'hawqala', 'tasbih-praise'];
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
const prompts = [
  'What is one small deed you can do consistently this week?',
  'Who could you help today without being asked?',
  'When did you pause before reacting today?',
  'What are you grateful for today?',
  'Who have you been meaning to check in on?',
  'What can you do to give your next prayer your full attention?',
  'What did you learn today that you can put into practice?',
];

export function setupPractice({ salah, stored, save, todayForPractice, shiftDate, dateLabel }) {
  const get = id => document.getElementById(id);
  const form = get('practice-form');
  const fields = [...salah.map(([key]) => key), 'quran', 'dhikr', 'kindness'];
  const drafts = new Map();
  const draftTimers = new Map();
  const preferenceKey = 'akhlaq.dhikr.preferences.v1';
  const dhikrPreferences = stored(preferenceKey);
  const haptics = get('dhikr-haptics');
  const dhikrType = get('dhikr-type');
  const dhikrGoal = get('dhikr-goal');
  const backupFile = get('backup-file');
  const restoreButton = get('import-backup');
  const backupStatus = get('backup-status');
  let pendingBackup;
  let practiceDay;
  let trackToday = true;
  let practicePointerActive = false;
  let pendingReflectionFeedback;
  // Saving is synchronous; defer layout changes until a pressed control receives its click.
  // Both status wrapping and weekly totals can otherwise move a date button under the finger.
  document.addEventListener('pointerdown', event => {
    if (event.target.closest?.('#practice')) practicePointerActive = true;
  }, true);
  for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => {
    if (!practicePointerActive) return;
    practicePointerActive = false;
    setTimeout(() => {
      if (!practicePointerActive && pendingReflectionFeedback) {
        const { day, success } = pendingReflectionFeedback;
        pendingReflectionFeedback = undefined;
        renderReflectionFeedback(day, success);
      }
    }, 0);
  }, true);

  function renderReflectionFeedback(day, success) {
    if (practicePointerActive) {
      pendingReflectionFeedback = { day, success };
      return;
    }
    if (day === practiceDay) get('save-status').textContent = success
      ? 'Saved on this device' : 'Not saved. Keep this page open and tap Save reflection to retry.';
    if (success) renderStats();
  }
  const native = window.AkhlaqNative;
  const nativeBuzz = native?.practiceTargetReached;
  const supportsBuzz = typeof nativeBuzz === 'function' || (!native && typeof navigator.vibrate === 'function');
  if (counters.includes(dhikrPreferences.phrase)) dhikrType.value = dhikrPreferences.phrase;
  if (haptics) {
    haptics.checked = dhikrPreferences.haptics === true;
    haptics.disabled = !supportsBuzz;
    haptics.title = supportsBuzz ? 'One short buzz when your counter reaches its target.' : 'Vibration is unavailable in this version or browser.';
    haptics.addEventListener('change', saveDhikrPreferences);
  }

  function saveDhikrPreferences() {
    if (!save(preferenceKey, { phrase: dhikrType.value, haptics: haptics?.checked === true })) {
      get('dhikr-status').textContent = 'Preference applied for now; it could not be saved.';
    }
  }

  function updateReflectionCount() {
    if (get('reflection-count')) get('reflection-count').textContent = form.elements.reflection.value.length + ' / 2,000 characters · Saves automatically';
  }

  function saveReflection(day) {
    clearTimeout(draftTimers.get(day));
    draftTimers.delete(day);
    if (!drafts.has(day)) return true;
    // Read the latest record so saving text cannot undo a prayer or counter changed elsewhere.
    const entry = dbEntry(day);
    entry.reflection = drafts.get(day);
    const success = save(prefix + day, entry);
    if (success) drafts.delete(day);
    renderReflectionFeedback(day, success);
    return success;
  }

  function flushReflections() {
    // Backgrounding can interrupt a gesture without delivering pointerup or pointercancel.
    practicePointerActive = false;
    if (pendingReflectionFeedback) {
      const { day, success } = pendingReflectionFeedback;
      pendingReflectionFeedback = undefined;
      renderReflectionFeedback(day, success);
    }
    for (const day of drafts.keys()) saveReflection(day);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) flushReflections();
  });
  window.addEventListener('pagehide', flushReflections);
  window.addEventListener('akhlaq-before-backup', flushReflections);

  for (const [key, label] of salah) {
    const check = document.createElement('label');
    const input = document.createElement('input');
    Object.assign(input, { type: 'checkbox', name: key });
    check.append(input, ' ' + label);
    get('prayer-checks').append(check);
  }

  function dbEntry(day = practiceDay) {
    const entry = stored(prefix + day);
    return isRecord(entry) ? entry : {};
  }

  function renderTodayLog() {
    const entry = dbEntry(todayForPractice());
    const logged = salah.filter(([key]) => entry[key] === true).length;
    for (const button of document.querySelectorAll('[data-log-prayer]')) {
      const checked = entry[button.dataset.logPrayer] === true;
      button.setAttribute('aria-pressed', String(checked));
      const label = button.querySelector('.prayer-log-label');
      if (label) label.textContent = checked ? '✓ Prayed' : 'Mark prayed';
      else button.textContent = checked ? '✓ Logged' : 'Log';
    }
    get('today-prayer-progress').textContent = logged + ' of ' + salah.length + ' prayers logged';
  }

  function toggleTodayPrayer(key) {
    const today = todayForPractice();
    const entry = dbEntry(today);
    entry[key] = entry[key] !== true;
    if (!save(prefix + today, entry)) {
      get('today-prayer-progress').textContent = 'Could not save. Browser storage is unavailable.';
      return;
    }
    if (today === practiceDay) form.elements[key].checked = entry[key];
    renderStats();
  }

  function renderStats() {
    renderTodayLog();
    const today = todayForPractice();
    const rows = Array.from({ length: 7 }, (_, index) => shiftDate(today, index - 6));
    let prayersLogged = 0;
    let habitsLogged = 0;
    let reflections = 0;
    let dhikrCount = 0;
    const week = get('week-practice');
    const existing = new Map([...week.children].map(button => [button.dataset.day, button]));
    const buttons = rows.map(day => {
      const entry = dbEntry(day);
      const prayers = salah.filter(([key]) => entry[key] === true).length;
      prayersLogged += prayers;
      if (typeof entry.reflection === 'string' && entry.reflection.trim()) reflections++;
      dhikrCount += counters.reduce((total, phrase) => total + counterState(entry, phrase).count, 0);
      habitsLogged += ['quran', 'dhikr', 'kindness'].filter(key => entry[key] === true).length;
      let button = existing.get(day);
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.dataset.day = day;
        button.append(dateLabel(day).split(',')[0].slice(0, 3), document.createElement('strong'));
        button.addEventListener('click', () => {
          trackToday = day === todayForPractice();
          show(day);
        });
      }
      const count = button.querySelector('strong');
      button.setAttribute('aria-label', dateLabel(day, true) + ', ' + prayers + ' of ' + salah.length + ' prayers logged');
      if (day === practiceDay) button.setAttribute('aria-current', 'date');
      else button.removeAttribute('aria-current');
      count.textContent = prayers + '/' + salah.length;
      return button;
    });
    // Preserve focused date buttons while autosave updates the totals.
    if (buttons.some((button, index) => week.children[index] !== button)) week.replaceChildren(...buttons);
    get('week-totals').textContent = prayersLogged + ' prayers logged · ' + habitsLogged + ' habits checked · '
      + reflections + (reflections === 1 ? ' reflection' : ' reflections') + ' · ' + dhikrCount + ' dhikr counted';
    if (get('practice-summary')) {
      const selected = dbEntry();
      const prayers = salah.filter(([key]) => selected[key] === true).length;
      const habits = ['quran', 'dhikr', 'kindness'].filter(key => selected[key] === true).length;
      get('practice-summary').textContent = prayers + ' of ' + salah.length + ' prayers · ' + habits + ' of 3 habits · Your own pace, one day at a time';
    }
  }

  function renderDhikr(entry = dbEntry()) {
    const [transliteration, arabic] = dhikrType.selectedOptions[0].textContent.split(' · ');
    get('dhikr-arabic').textContent = arabic;
    get('dhikr-transliteration').textContent = transliteration;
    const { count, goal } = counterState(entry, dhikrType.value);
    dhikrGoal.value = String(goal);
    get('dhikr-count').textContent = count;
    get('dhikr-add').dataset.digits = String(count).length;
    const progress = get('dhikr-progress');
    progress.max = goal;
    progress.value = Math.min(goal, count);
    progress.setAttribute('aria-valuetext', count + ' counted, personal target ' + goal);
    get('dhikr-add').setAttribute('aria-label', transliteration + ': ' + count + '. Tap to add one');
    get('dhikr-progress-text').textContent = count >= goal ? 'Target reached' : (goal - count) + ' to reach ' + goal;
    get('dhikr-minus').disabled = count === 0;
    get('dhikr-reset').disabled = count === 0;
  }

  function show(day) {
    if (practiceDay && day !== practiceDay) saveReflection(practiceDay);
    practiceDay = day;
    const entry = dbEntry();
    for (const name of fields) form.elements[name].checked = entry[name] === true;
    form.elements.reflection.value = drafts.get(day) ?? entry.reflection ?? '';
    updateReflectionCount();
    get('practice-date').textContent = dateLabel(day, true);
    get('dhikr-date').textContent = dateLabel(day, true);
    get('reflection-prompt').textContent = prompts[new Date(day + 'T12:00:00Z').getUTCDay()];
    get('later').disabled = day >= todayForPractice();
    get('save-status').textContent = drafts.has(day) ? 'Reflection not saved yet. Tap Save reflection to retry.' : '';
    get('today').disabled = day === todayForPractice();
    get('dhikr-use-today').disabled = day === todayForPractice();
    get('dhikr-status').textContent = '';
    renderStats();
    renderDhikr(entry);
  }

  function saveCheckbox(input) {
    if (!fields.includes(input.name)) return;
    const entry = dbEntry();
    const previous = entry[input.name] === true;
    // Only write the changed field: a second tab may have updated another habit.
    entry[input.name] = input.checked;
    const success = save(prefix + practiceDay, entry);
    if (!success) input.checked = previous;
    get('save-status').textContent = success ? (drafts.has(practiceDay) ? 'Saving reflection…' : 'Saved on this device')
      : 'Not saved. Browser storage is unavailable; try again.';
    if (success) renderStats();
  }

  function setCounter(change) {
    const entry = dbEntry();
    const phrase = dhikrType.value;
    if (!isRecord(entry.counters)) entry.counters = {};
    const state = counterState(entry, phrase);
    const newCount = Math.min(99999, Math.max(0, state.count + change));
    const goal = Number(dhikrGoal.value);
    entry.counters[phrase] = { count: newCount, goal };
    const success = save(prefix + practiceDay, entry);
    const justReached = state.count < goal && newCount >= goal;
    get('dhikr-status').textContent = success ? (justReached ? 'Target reached.' : '') : 'Browser storage is unavailable.';
    renderDhikr(success ? entry : dbEntry());
    if (success) renderStats();
    if (success && justReached && supportsBuzz && haptics?.checked && !document.hidden) {
      try {
        if (typeof nativeBuzz === 'function') native.practiceTargetReached();
        else navigator.vibrate?.(35);
      } catch { /* The visible target confirmation still works without vibration. */ }
    }
  }

  form.elements.reflection.addEventListener('input', event => {
    drafts.set(practiceDay, event.target.value);
    get('save-status').textContent = 'Saving reflection…';
    updateReflectionCount();
    const day = practiceDay;
    clearTimeout(draftTimers.get(day));
    draftTimers.set(day, setTimeout(() => saveReflection(day), 600));
  });
  form.elements.reflection.addEventListener('blur', () => saveReflection(practiceDay));
  form.addEventListener('change', event => {
    if (event.target.type === 'checkbox') saveCheckbox(event.target);
  });
  form.addEventListener('submit', event => {
    event.preventDefault();
    drafts.set(practiceDay, form.elements.reflection.value);
    saveReflection(practiceDay);
  });
  get('earlier').addEventListener('click', () => {
    trackToday = false;
    show(shiftDate(practiceDay, -1));
  });
  get('later').addEventListener('click', () => {
    const day = shiftDate(practiceDay, 1);
    if (day <= todayForPractice()) {
      trackToday = day === todayForPractice();
      show(day);
    }
  });
  get('today').addEventListener('click', () => {
    trackToday = true;
    show(todayForPractice());
  });
  get('dhikr-use-today').addEventListener('click', () => get('today').click());
  dhikrType.addEventListener('change', () => {
    get('dhikr-status').textContent = '';
    saveDhikrPreferences();
    renderDhikr();
  });
  dhikrGoal.addEventListener('change', () => setCounter(0));
  get('dhikr-add').addEventListener('click', () => setCounter(1));
  get('dhikr-minus').addEventListener('click', () => setCounter(-1));
  get('dhikr-reset').addEventListener('click', () => {
    if (!counterState(dbEntry(), dhikrType.value).count) return;
    get('dhikr-reset-dialog').showModal();
  });
  get('dhikr-confirm-reset').addEventListener('click', () => setCounter(-counterState(dbEntry(), dhikrType.value).count));

  get('export-backup').addEventListener('click', () => {
    try {
      const entries = {};
      for (let index = 0; index < localStorage.length; index++) {
        const key = localStorage.key(index);
        const day = key?.slice(prefix.length);
        if (key?.startsWith(prefix) && dayPattern.test(day)) entries[day] = stored(key);
      }
      // Include any in-memory drafts even if device storage is temporarily full.
      for (const [day, reflection] of drafts) entries[day] = { ...dbEntry(day), reflection };
      downloadFile('akhlaq-practice-' + todayForPractice() + '.json',
        JSON.stringify({ version: 1, entries }, null, 2), 'application/json');
      backupStatus.textContent = window.AkhlaqNative ? 'Choose a location to save your practice backup.' : 'Backup download requested. Check your browser downloads.';
    } catch {
      backupStatus.textContent = 'Browser storage is unavailable.';
    }
  });

  backupFile.addEventListener('change', async () => {
    pendingBackup = undefined;
    restoreButton.disabled = true;
    const file = backupFile.files[0];
    if (!file) {
      backupStatus.textContent = '';
      return;
    }
    try {
      if (file.size > 4_000_000) throw new Error('size');
      const data = JSON.parse(await file.text());
      if (file !== backupFile.files[0]) return;
      pendingBackup = validateBackup(data, fields);
      restoreButton.disabled = !pendingBackup.length;
      backupStatus.textContent = pendingBackup.length ? pendingBackup.length + (pendingBackup.length === 1 ? ' day available to restore.' : ' days available to restore.')
        : 'This backup contains no days.';
    } catch {
      if (file === backupFile.files[0]) backupStatus.textContent = 'Choose a valid Akhlaq backup under 4 MB.';
    }
  });

  restoreButton.addEventListener('click', () => {
    if (!pendingBackup?.length) return;
    let imported = 0, kept = 0;
    try {
      for (const [day, entry] of pendingBackup) {
        // Keep entries already on this device, including unchecked habits or cleared reflections.
        if (localStorage.getItem(prefix + day) !== null || drafts.has(day)) { kept++; continue; }
        localStorage.setItem(prefix + day, JSON.stringify(entry));
        imported++;
      }
      backupStatus.textContent = imported + (imported === 1 ? ' day restored.' : ' days restored.') + (kept ? ' ' + kept + (kept === 1 ? ' existing day kept unchanged.' : ' existing days kept unchanged.') : '');
      pendingBackup = undefined;
      restoreButton.disabled = true;
      backupFile.value = '';
    } catch {
      backupStatus.textContent = 'Storage stopped the restore after ' + imported + ' days. You can retry.';
    }
    show(practiceDay);
  });

  return {
    navigate(page, previousPage) {
      if (previousPage === 'practice' && page !== previousPage) saveReflection(practiceDay);
      if (page === 'dhikr' && previousPage !== 'practice' && previousPage !== 'dhikr') {
        trackToday = true;
        show(todayForPractice());
      }
    },
    refresh() {
      const today = todayForPractice();
      show(trackToday || !practiceDay || practiceDay > today ? today : practiceDay);
    },
    renderTodayLog,
    toggleTodayPrayer,
    hasUnsavedReflection: () => drafts.size > 0,
  };
}

const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);

function counterState(entry, phrase) {
  const state = entry.counters?.[phrase];
  return {
    count: Number.isInteger(state?.count) && state.count >= 0 && state.count <= 99999 ? state.count : 0,
    goal: [33, 99, 100].includes(state?.goal) ? state.goal : 33,
  };
}

export function validateBackup(data, fields) {
  if (data?.version !== 1 || !isRecord(data.entries)) throw new Error('Invalid backup');
  return Object.entries(data.entries).map(([day, entry]) => {
    const date = new Date(day + 'T12:00:00Z');
    if (!dayPattern.test(day) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== day || !isRecord(entry)) {
      throw new Error('Invalid backup entry');
    }
    const result = Object.fromEntries(fields.map(field => [field, entry[field] === true]));
    result.reflection = typeof entry.reflection === 'string' ? entry.reflection.slice(0, 2000) : '';
    result.counters = {};
    for (const phrase of counters) {
      const state = entry.counters?.[phrase];
      if (Number.isInteger(state?.count) && state.count >= 0 && state.count <= 99999 && [33, 99, 100].includes(state.goal)) {
        result.counters[phrase] = { count: state.count, goal: state.goal };
      }
    }
    return [day, result];
  });
}
