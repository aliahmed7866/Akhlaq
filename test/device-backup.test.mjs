import test from 'node:test';
import assert from 'node:assert/strict';
import { collectDeviceBackup, validateDeviceBackup, restoreDeviceBackup } from '../public/device-backup.js';
class Storage {
  constructor(values = {}) { this.values = new Map(Object.entries(values)); }
  get length() { return this.values.size; }
  key(i) { return [...this.values.keys()][i]; }
  getItem(k) { return this.values.get(k) ?? null; }
  setItem(k,v) { if (this.fail === k) { this.fail = null; throw new Error('quota'); } this.values.set(k,v); }
  removeItem(k) { this.values.delete(k); }
}
const pack = records => ({ app:'akhlaq', version:2, records });
test('full backup preserves saved verses, hadiths, notes and practice without native alarms or foreign data', () => {
  const old = new Storage({'akhlaq.reader.v1':'{"bookmarks":[1,2]}', 'akhlaq.learning.preferences.v1':'{"saved":["5351"]}', 'akhlaq.practice.v1.2026-12-01':'{"reflection":"Private"}', 'akhlaq.calendar.note.2026-12-01':'{"text":"Remember"}', 'akhlaq.alerts.v1':'{"mode":"adhan"}', unrelated:'secret'});
  const backup = collectDeviceBackup(old); assert.equal(Object.keys(backup.records).length,4);
  const next = new Storage({unrelated:'keep'}); assert.equal(restoreDeviceBackup(next,backup),4);
  assert.equal(next.getItem('akhlaq.reader.v1'),old.getItem('akhlaq.reader.v1'));
  assert.equal(next.getItem('unrelated'),'keep'); assert.equal(next.getItem('akhlaq.alerts.v1'),null);
});
test('invalid payloads are rejected before any storage changes', () => {
  const s = new Storage({'akhlaq.home.v1':'{"practice":true}'});
  for (const bad of [pack({'akhlaq.practice.v1.2026-02-30':{}}),pack({unrelated:{}}),pack({'akhlaq.home.v1':null}),pack({'akhlaq.home.v1':[]}),{version:1,entries:{}}]) {
    assert.throws(()=>restoreDeviceBackup(s,bad)); assert.equal(s.length,1); assert.equal(s.getItem('akhlaq.home.v1'),'{"practice":true}');
  }
  assert.throws(()=>validateDeviceBackup(pack({'akhlaq.home.v1':{text:'a'.repeat(256001)}})));
});
test('quota failure rolls back existing values and removes partially imported new keys', () => {
  const s = new Storage({'akhlaq.home.v1':'{"practice":true}',unrelated:'keep'});
  s.fail='akhlaq.calendar.v1';
  assert.throws(()=>restoreDeviceBackup(s,pack({'akhlaq.home.v1':{practice:false},'akhlaq.reader.v1':{bookmarks:[1]},'akhlaq.calendar.v1':{offset:1}})),/previous records were put back/);
  assert.equal(s.getItem('akhlaq.home.v1'),'{"practice":true}'); assert.equal(s.getItem('akhlaq.reader.v1'),null);assert.equal(s.getItem('unrelated'),'keep');
});
test('the 4 MB backup limit measures UTF-8 so multilingual files can be restored', () => {
  const records = Object.fromEntries(Array.from({length:20},(_,i)=>['akhlaq.practice.v1.2026-12-'+String(i+1).padStart(2,'0'),{reflection:'ا'.repeat(110000)}]));
  assert.ok(JSON.stringify(pack(records)).length < 4000000);
  assert.throws(()=>validateDeviceBackup(pack(records)),/4 MB/);
});
