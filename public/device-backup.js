import { downloadFile } from './calendar.js';

const keys = new Set(['akhlaq.settings.v1', 'akhlaq.comfort.v1', 'akhlaq.home.v1',
  'akhlaq.appearance.v1', 'akhlaq.reader.v1', 'akhlaq.reader.focus',
  'akhlaq.learning.preferences.v1', 'akhlaq.hadith.reading.v1',
  'akhlaq.dhikr.preferences.v1', 'akhlaq.calendar.v1', 'akhlaq.kalimat.v1']);
const dated = /^(akhlaq\.practice\.v1\.|akhlaq\.calendar\.note\.)(\d{4}-\d{2}-\d{2})$/;
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function allowed(key) {
  if (keys.has(key)) return true;
  const match = dated.exec(key);
  if (!match) return false;
  const day = new Date(match[2] + 'T12:00:00Z');
  return Number.isFinite(+day) && day.toISOString().slice(0, 10) === match[2];
}
export function validateDeviceBackup(input) {
  if (!record(input) || input.app !== 'akhlaq' || input.version !== 2 || !record(input.records)) throw new Error('Choose a full Akhlaq backup.');
  const entries = Object.entries(input.records);
  if (entries.length > 20000 || new TextEncoder().encode(JSON.stringify(input)).byteLength > 4000000) throw new Error('Backup exceeds the 4 MB limit.');
  for (const [key, value] of entries) {
    if (!allowed(key) || !record(value) || JSON.stringify(value).length > 256000) throw new Error('The backup contains an unsupported record.');
  }
  return entries.map(([key, value]) => [key, JSON.stringify(value)]);
}
export function collectDeviceBackup(storage) {
  const records = {};
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (allowed(key)) records[key] = JSON.parse(storage.getItem(key));
  }
  const result = {app: 'akhlaq', version: 2, exportedAt: new Date().toISOString(), records};
  validateDeviceBackup(result);
  return result;
}
export function restoreDeviceBackup(storage, input) {
  // Validate the complete payload before touching storage. Preserve unrelated keys.
  const entries = validateDeviceBackup(input);
  const before = entries.map(([key]) => [key, storage.getItem(key)]);
  try {
    for (const [key, value] of entries) storage.setItem(key, value);
  } catch (error) {
    try {
      // Free all changed keys first so rollback also works after quota exhaustion.
      for (const [key] of entries) storage.removeItem(key);
      for (const [key, value] of before) if (value !== null) storage.setItem(key, value);
    } catch { throw new Error('Restore could not finish and storage also blocked recovery. Keep both backups and free device storage before trying again.'); }
    throw new Error('Nothing was restored. Your previous records were put back. Free some storage and try again.');
  }
  return entries.length;
}
export function setupDeviceBackup() {
  const get = id => document.getElementById(id);
  const status = get('device-backup-status'), file = get('device-backup-file');
  const restore = get('restore-device-backup'), consent = get('device-backup-confirm');
  let pending, generation = 0;
  get('export-device-backup').onclick = () => {
    try {
      // Flush any reflection draft before collecting the snapshot.
      window.dispatchEvent(new Event('akhlaq-before-backup'));
      const backup = collectDeviceBackup(localStorage);
      downloadFile('akhlaq-device-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(backup), 'application/json');
      status.textContent = window.AkhlaqNative ? 'Choose a private location. Wait for “File saved” before uninstalling.' : 'Backup download requested. Check that the file was saved before uninstalling.';
    } catch { status.textContent = 'Could not prepare a complete backup. Keep the app installed and check available storage.'; }
  };
  file.onchange = async () => {
    const attempt = ++generation, chosen = file.files[0];
    pending = undefined; consent.checked = false; restore.disabled = true;
    get('device-backup-reload').hidden = true;
    if (!chosen) { status.textContent = ''; return; }
    try {
      if (chosen.size > 4000000) throw new Error('Choose a full backup under 4 MB.');
      const input = JSON.parse(await chosen.text());
      const entries = validateDeviceBackup(input);
      if (attempt !== generation) return;
      pending = input;
      status.textContent = entries.length + ' saved records or preferences are ready. Restoring replaces matching records; other data stays as it is.';
    } catch (error) { if (attempt === generation) status.textContent = error instanceof SyntaxError ? 'This file is not valid JSON.' : error.message; }
  };
  consent.onchange = () => { restore.disabled = !pending || !consent.checked; };
  restore.onclick = () => {
    if (!pending || !consent.checked) return;
    try {
      window.dispatchEvent(new Event('akhlaq-before-backup'));
      const count = restoreDeviceBackup(localStorage, pending);
      pending = undefined; restore.disabled = true; consent.checked = false; file.value = '';
      status.textContent = count + ' records restored. Reload to apply them, then check your location and reminder settings.';
      get('device-backup-reload').hidden = false;
    } catch (error) { status.textContent = error.message; }
  };
  get('device-backup-reload').onclick = () => location.reload();
  window.addEventListener('akhlaq-export', event => {
    if (!event.detail?.name?.startsWith('akhlaq-device-')) return;
    status.textContent = ({saved:'File saved. Keep this backup private. You can now transfer it to your new installation.', cancelled:'Save cancelled. No backup was saved. Keep the app installed.', busy:'Finish the open save dialog first.', error:'The backup could not be saved. Keep the app installed and try another location.'})[event.detail.status] || 'Check your chosen save location.';
  });
}
