const methods = new Set(['MoonsightingCommittee', 'MuslimWorldLeague', 'Karachi', 'Egyptian', 'NorthAmerica', 'UmmAlQura']);
const madhabs = new Set(['hanafi', 'standard']);
const highLatitudes = new Set(['default', 'twilight', 'seventh', 'middle']);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const coordinate = (value, limit) => Number.isFinite(value) && Math.abs(value) <= limit;
const offset = value => Number.isInteger(value) && Math.abs(value) <= 60;

function validZone(value) {
  if (typeof value !== 'string' || !value || value.length > 80) return false;
  try { new Intl.DateTimeFormat('en', { timeZone: value }).format(0); return true; }
  catch { return false; }
}

/** Recover stored settings before any form, calendar or date formatter uses them.
 * Defaults are the app's trusted defaults. This never mutates or overwrites storage.
 */
export function cleanSettings(value, defaults) {
  const saved = record(value) ? value : {};
  const candidate = { ...defaults, ...saved };
  // Keep location as one unit: a repaired coordinate combined with the other old
  // coordinate would describe somewhere the user never selected.
  const validLocation = coordinate(candidate.latitude, 90) && coordinate(candidate.longitude, 180) && validZone(candidate.zone);
  const location = validLocation ? candidate : defaults;
  const hasSavedCoordinates = coordinate(saved.latitude, 90) && coordinate(saved.longitude, 180);
  const locatedAt = validLocation && hasSavedCoordinates && Number.isSafeInteger(saved.locatedAt)
    && saved.locatedAt > 0 && saved.locatedAt <= 8_640_000_000_000_000 ? saved.locatedAt : 0;
  let city = typeof location.city === 'string' && location.city.length <= 120 ? location.city : defaults.city;
  // A partial/corrupt record must not enable Qibla and reminders for example coordinates.
  if (city === 'Manual coordinates' && !hasSavedCoordinates) city = defaults.city;
  const offsets = Array.isArray(saved.offsets) && saved.offsets.length === 6 ? saved.offsets : defaults.offsets;
  return {
    city,
    latitude: location.latitude,
    longitude: location.longitude,
    zone: location.zone,
    method: methods.has(candidate.method) ? candidate.method : defaults.method,
    madhab: madhabs.has(candidate.madhab) ? candidate.madhab : defaults.madhab,
    highLatitude: highLatitudes.has(candidate.highLatitude) ? candidate.highLatitude : defaults.highLatitude,
    offsets: Array.from({ length: 6 }, (_, index) => offset(offsets[index]) ? offsets[index] : defaults.offsets[index]),
    locatedAt,
    locationAccuracy: validLocation && hasSavedCoordinates && Number.isFinite(saved.locationAccuracy)
      && saved.locationAccuracy >= 0 ? saved.locationAccuracy : 0,
  };
}
