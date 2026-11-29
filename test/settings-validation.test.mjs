import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanSettings } from '../public/settings-validation.js';
import { calculate } from '../prayer.mjs';

const defaults = Object.freeze({
  city: 'Manchester', latitude: 53.4808, longitude: -2.2426, zone: 'Europe/London',
  method: 'MoonsightingCommittee', madhab: 'hanafi', highLatitude: 'default', offsets: Object.freeze(Array(6).fill(0)),
});
const paris = Object.freeze({
  city: 'My location', latitude: 48.8566, longitude: 2.3522, zone: 'Europe/Paris',
  method: 'MuslimWorldLeague', madhab: 'standard', highLatitude: 'seventh',
  offsets: Object.freeze([1, -2, 0, 5, 0, 2]), locatedAt: 1790000000000, locationAccuracy: 24,
});
const schedule = settings => calculate(new URLSearchParams({
  lat: settings.latitude, lon: settings.longitude, zone: settings.zone, method: settings.method,
  madhab: settings.madhab, highLatitude: settings.highLatitude, offsets: settings.offsets.join(','),
}), new Date('2026-11-29T12:00:00Z'));

test('valid saved and legacy settings survive normalization without shared arrays', () => {
  const cleaned = cleanSettings(paris, defaults);
  assert.deepEqual(cleaned, paris);
  assert.notEqual(cleaned.offsets, paris.offsets);
  const legacy = { ...paris }; delete legacy.locatedAt; delete legacy.locationAccuracy;
  assert.deepEqual(cleanSettings(legacy, defaults), { ...legacy, locatedAt: 0, locationAccuracy: 0 });
  assert.equal(schedule(cleaned).zone, 'Europe/Paris');
  assert.deepEqual(cleanSettings({ ...paris, latitude: 0, longitude: 0, zone: 'UTC' }, defaults), { ...paris, latitude: 0, longitude: 0, zone: 'UTC' });
});

test('invalid coordinate or time zone resets the whole location without losing calculation preferences', () => {
  for (const corrupted of [{ latitude: null }, { longitude: 181 }, { latitude: '48.8566' }, { zone: 'Manchester' }, { zone: {} }, { zone: null }]) {
    const settings = cleanSettings({ ...paris, ...corrupted }, defaults);
    for (const key of ['latitude', 'longitude', 'zone', 'city']) assert.equal(settings[key], defaults[key]);
    assert.equal(settings.locatedAt, 0);
    assert.equal(settings.locationAccuracy, 0);
    assert.equal(settings.method, paris.method);
    assert.deepEqual(settings.offsets, paris.offsets);
    assert.doesNotThrow(() => schedule(settings));
  }
});

test('malformed root objects, enums and adjustments always produce calculable settings', () => {
  for (const value of [null, [], true, 42, 'settings', { offsets: null }, { offsets: [1] },
    { method: '__proto__', madhab: [], highLatitude: {} }, { offsets: [0, NaN, Infinity, {}, 61, '4'] }]) {
    const cleaned = cleanSettings(value, defaults);
    assert.equal(cleaned.offsets.length, 6);
    assert.doesNotThrow(() => schedule(cleaned));
  }
  assert.deepEqual(cleanSettings({ offsets: [-60, 60, 2.5, null, 4, -3] }, defaults).offsets, [-60, 60, 0, 0, 4, -3]);
  assert.deepEqual(cleanSettings({ offsets: new Array(6) }, defaults).offsets, [0, 0, 0, 0, 0, 0]);
});

test('partial location metadata cannot activate an example location', () => {
  const partial = cleanSettings({ city: 'Manual coordinates', locatedAt: paris.locatedAt, locationAccuracy: 10 }, defaults);
  assert.equal(partial.city, defaults.city);
  assert.equal(partial.locatedAt, 0);
  assert.equal(partial.locationAccuracy, 0);
  const manual = cleanSettings({ ...paris, city: 'Manual coordinates', locatedAt: -1, locationAccuracy: -1 }, defaults);
  assert.equal(manual.city, 'Manual coordinates');
  assert.equal(manual.locatedAt, 0);
  assert.equal(manual.locationAccuracy, 0);
  assert.equal(cleanSettings({ ...paris, locatedAt: Infinity, locationAccuracy: Infinity }, defaults).locatedAt, 0);
});
