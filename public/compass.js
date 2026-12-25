const radians = Math.PI / 180;

export function wrap(degrees) {
  return (degrees % 360 + 360) % 360;
}

export function turnAngle(from, to) {
  return wrap(to - from + 180) - 180;
}

export function smoothHeading(previous, next, weight) {
  return previous === null ? next : previous + turnAngle(previous, next) * weight;
}

// A confirmed match is a single event, not a vibration on every sensor sample.
export function createAlignmentCue() {
  let armed = true, awaySince = null, lastSample = null, lastBuzz = -Infinity;
  return {
    reset() { armed = true; awaySince = lastSample = null; lastBuzz = -Infinity; },
    update({ aligned, reliable, turn, now }) {
      if (!reliable || !Number.isFinite(turn) || !Number.isFinite(now)) { awaySince = lastSample = null; return false; }
      if (lastSample !== null && (now <= lastSample || now - lastSample > 400)) awaySince = null;
      lastSample = now;
      if (Math.abs(turn) >= 12) {
        awaySince ??= now;
        if (now - awaySince >= 600) armed = true;
      } else awaySince = null;
      if (!aligned || !armed || now - lastBuzz < 4000) return false;
      armed = false; lastBuzz = now; return true;
    },
  };
}

// Sensor error estimates and stability serve different purposes: a steady wrong heading is possible.
export function createHeadingTracker() {
  let samples = [];
  return {
    reset() { samples = []; },
    update(heading, now) {
      if (!Number.isFinite(heading) || !Number.isFinite(now)) { samples = []; return false; }
      if (samples.length && (now <= samples.at(-1).at || now - samples.at(-1).at > 400)) samples = [];
      samples.push({ heading, at: now });
      samples = samples.filter(s => now - s.at <= 1200);
      if (samples.length < 8 || now - samples[0].at < 800) return false;
      const offsets = samples.map(s => turnAngle(samples[0].heading, s.heading));
      return Math.max(...offsets) - Math.min(...offsets) <= 6;
    },
  };
}

export function readHeading(event, rotation, declination, expectedStrength = null) {
  if (event.issue) return { issue: event.issue };
  const { alpha, beta, gamma, absolute, webkitCompassHeading, webkitCompassAccuracy } = event;
  const android = Number.isFinite(event.magneticHeading);
  const apple = Number.isFinite(webkitCompassHeading) && webkitCompassHeading >= 0;
  if (!android && !apple && (!absolute || ![alpha, beta, gamma].every(Number.isFinite))) return null;
  if (!Number.isFinite(declination)) return { issue: 'correction' };
  if (android && (!Number.isFinite(event.accuracyStatus) || event.accuracyStatus < 2 || (Number.isFinite(event.magneticAccuracy) && event.magneticAccuracy < 2))) return { issue: 'calibration' };
  const strength = event.magneticStrength;
  if (Number.isFinite(strength) && (strength < 10 || strength > 100 || (Number.isFinite(expectedStrength) && Math.abs(strength - expectedStrength) > Math.max(15, expectedStrength * .35)))) return { issue: 'interference' };
  const accuracy = android ? event.headingAccuracy : apple ? webkitCompassAccuracy : null;
  if (Number.isFinite(accuracy) && (accuracy < 0 || accuracy > 20)) return { issue: 'calibration' };
  if (!Number.isFinite(beta) || !Number.isFinite(gamma) || Math.cos(beta * radians) * Math.cos(gamma * radians) < Math.cos(35 * radians)) return { issue: 'tilt' };
  if (android || apple) return { heading: wrap((android ? event.magneticHeading : webkitCompassHeading + rotation) + declination), accuracy: Number.isFinite(accuracy) ? accuracy : null };

  // Project the screen's top edge onto East/North after intrinsic Z-X-Y rotation.
  const pitch = beta * radians, roll = gamma * radians, yaw = alpha * radians, screen = rotation * radians;
  const x = Math.sin(screen), y = Math.cos(screen);
  const u = Math.cos(roll) * x;
  const v = Math.sin(pitch) * Math.sin(roll) * x + Math.cos(pitch) * y;
  if (Math.hypot(u, v) < .58) return { issue: 'tilt' };
  const east = Math.cos(yaw) * u - Math.sin(yaw) * v;
  const north = Math.sin(yaw) * u + Math.cos(yaw) * v;
  return { heading: wrap(Math.atan2(east, north) / radians + declination), accuracy: null };
}

const directions = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
const degrees = value => Math.round(wrap(value)) % 360 + '°';
const cardinal = value => directions[Math.round(wrap(value) / 22.5) % 16];

export function setupCompass() {
  const native = window.AkhlaqNative;
  const get = id => document.getElementById(id);
  const button = get('compass'), note = get('compass-note'), dial = get('compass-dial');
  const rose = get('dial-rose'), needle = get('needle'), quality = get('compass-quality');
  // This is a live region: writing the same guidance on every sensor sample
  // repeatedly interrupts screen readers even when the direction has not changed.
  const announce = message => { if (note.textContent !== message) note.textContent = message; };
  const tracker = createHeadingTracker();
  const cue = createAlignmentCue(), vibration = get('qibla-vibrate');
  try { vibration.checked = localStorage.getItem('akhlaq.qibla.buzz') !== 'off'; } catch { }
  const supportsBuzz = !!native?.qiblaAligned || (!native && typeof navigator.vibrate === 'function');
  vibration.disabled = !supportsBuzz;
  get('qibla-vibration-help').textContent = supportsBuzz ? 'One short buzz after a steady match. Your phone’s vibration settings apply.' : 'Vibration is unavailable here. The compass still shows a visual match.';
  vibration.addEventListener('change', () => {
    try { localStorage.setItem('akhlaq.qibla.buzz', vibration.checked ? 'on' : 'off'); }
    catch { get('qibla-vibration-help').textContent = 'Applied for now; this preference could not be saved.'; }
  });
  let position, listening = false, promptPending = false, heading = null, previousTime = 0;
  let initialTimer, staleTimer, absoluteReceived = false, rotation, lastSampleAt = null;
  function draw() {
    rose.style.transform = 'rotate(' + -(heading ?? 0) + 'deg)';
    rose.style.setProperty('--heading', (heading ?? 0) + 'deg');
    needle.hidden = heading === null || !Number.isFinite(position?.bearing);
    if (!needle.hidden) {
      const pointer = position.bearing - heading;
      needle.style.transform = 'rotate(' + pointer + 'deg)';
      needle.style.setProperty('--pointer-angle', pointer + 'deg');
    }
    get('phone-heading').textContent = heading === null ? '—' : degrees(heading) + ' ' + cardinal(heading);
    dial.dataset.live = String(heading !== null);
  }
  function resetHeading() {
    heading = null; previousTime = 0; tracker.reset(); cue.update({reliable:false}); dial.dataset.aligned = 'false';
    get('compass-turn').textContent = listening ? 'Checking direction…' : 'Start to find Qibla'; get('compass-centre').textContent = 'You'; draw();
  }
  const issues = {
    tilt: 'Lay the phone flatter, with its screen facing up.',
    calibration: 'Move away from metal or magnets. Slowly move the phone in a figure eight, then hold it flat.',
    interference: 'Possible magnetic interference. Remove magnetic cases and move away from metal, then try again.',
    correction: 'True-north correction is unavailable. Use the bearing in Direction details.',
    unsupported: 'This device has no usable north-referenced compass sensor. Use Direction details with a separate compass.',
    stale: 'Waiting for fresh sensor readings. Hold the phone flat or tap Recheck.',
  };
  function read(event) {
    if (!listening || !position) return;
    if (event.type === 'deviceorientationabsolute') absoluteReceived = true;
    if (event.type === 'deviceorientation' && absoluteReceived) return;
    const detail = event.detail || event;
    if (Number.isFinite(detail.sampleTime)) {
      if (lastSampleAt !== null && detail.sampleTime <= lastSampleAt) return;
      lastSampleAt = detail.sampleTime;
    }
    const angle = window.screen.orientation?.angle ?? Number(window.orientation ?? 0);
    const screenRotation = native ? detail.screenRotation : angle;
    if (rotation !== screenRotation) { resetHeading(); rotation = screenRotation; }
    const measurement = readHeading(detail, native ? 0 : angle, position.declination, position.magneticStrength);
    if (!measurement) return;
    clearTimeout(initialTimer); clearTimeout(staleTimer);
    if (measurement.issue === 'unsupported') return stop(issues.unsupported);
    staleTimer = setTimeout(() => { resetHeading(); quality.textContent = 'Readings paused'; announce(issues.stale); }, 1500);
    if (measurement.issue) {
      resetHeading(); quality.textContent = measurement.issue === 'tilt' ? 'Hold flat' : 'Check sensor';
      get('compass-turn').textContent = {tilt:'Hold your phone flat',calibration:'Calibrate compass',interference:'Move away from metal',stale:'Reading paused'}[measurement.issue] || 'Check compass';
      announce(issues[measurement.issue] || issues.calibration); return;
    }
    const now = performance.now();
    const stable = tracker.update(measurement.heading, now);
    const weight = 1 - Math.exp(-Math.max(now - previousTime, 20) / 160);
    heading = smoothHeading(heading, measurement.heading, weight); previousTime = now; draw();
    const turn = turnAngle(heading, position.bearing), rawTurn = turnAngle(measurement.heading, position.bearing);
    const locationError = position.locationAccuracy > 0 ? Math.atan2(position.locationAccuracy, position.distanceKm * 1000) / radians : 0;
    const known = Number.isFinite(measurement.accuracy);
    const reliable = known && measurement.accuracy <= 10 && locationError <= 3;
    quality.textContent = known ? 'Sensor estimate ±' + Math.ceil(measurement.accuracy) + '°' : 'Approximate · accuracy not reported';
    if (locationError > 3) quality.textContent = 'Location too approximate · refresh GPS';
    get('compass-source').textContent = detail.source || 'Browser compass';
    const wasAligned = dial.dataset.aligned === 'true';
    const tolerance = wasAligned ? 6 : 4;
    const aligned = stable && reliable && Math.abs(turn) <= tolerance && Math.abs(rawTurn) <= tolerance;
    if (cue.update({ aligned, reliable, turn: rawTurn, now }) && vibration.checked && supportsBuzz && !document.hidden && !get('qibla').hidden) {
      try { if (native) native.qiblaAligned(); else navigator.vibrate(35); } catch { /* Visual confirmation remains available. */ }
    }
    dial.dataset.aligned = String(aligned);
    get('compass-centre').textContent = aligned ? '✓' : 'You';
    get('compass-turn').textContent = aligned ? 'Facing Qibla' : Math.abs(turn) <= 4 ? 'Hold steady' : Math.round(Math.abs(turn)) + '° ' + (turn > 0 ? 'right' : 'left');
    announce(aligned ? 'Qibla is ahead. Keep the top of your phone pointing this way.'
      : Math.abs(turn) <= 4 ? (reliable ? 'Hold still for a moment to check direction.' : 'Approximate direction. Check against a trusted compass or local prayer space.')
      : 'Turn slowly ' + (turn > 0 ? 'right' : 'left') + ' until the gold QIBLA marker reaches the top guide.');
  }
  function stop(message = 'Start the compass, then point the top of your phone towards the arrow.') {
    listening = false; clearTimeout(initialTimer); clearTimeout(staleTimer);
    if (native) { native.compass(false); window.removeEventListener('akhlaq-heading', read); }
    for (const name of ['deviceorientationabsolute', 'deviceorientation']) window.removeEventListener(name, read);
    resetHeading(); button.textContent = 'Start compass'; button.setAttribute('aria-pressed', 'false');
    get('compass-recheck').hidden = true; quality.textContent = 'Compass off'; announce(message);
  }
  async function start() {
    if (promptPending || !position?.locationReady) return;
    if (!Number.isFinite(position?.declination)) return stop(issues.correction);
    promptPending = true;
    try {
      if (!native && typeof window.DeviceOrientationEvent?.requestPermission === 'function' && await window.DeviceOrientationEvent.requestPermission(true) !== 'granted') return stop('Motion access was denied. Use Direction details with a separate compass.');
      if (document.hidden || get('qibla').hidden) return;
      listening = true; absoluteReceived = false; rotation = undefined; lastSampleAt = null; cue.reset();
      button.textContent = 'Stop compass'; button.setAttribute('aria-pressed', 'true'); get('compass-recheck').hidden = false;
      quality.textContent = 'Checking sensor…'; announce('Hold flat, screen up, away from magnets and metal.');
      initialTimer = setTimeout(() => stop('No compass reading. Check motion permissions or use Direction details.'), 8500);
      if (native) { window.addEventListener('akhlaq-heading', read); native.compass(true); }
      else for (const name of ['deviceorientationabsolute', 'deviceorientation']) window.addEventListener(name, read);
    } catch { stop('Compass unavailable. Use Direction details with a separate compass.'); }
    finally { promptPending = false; }
  }
  button.addEventListener('click', () => listening ? stop() : start());
  get('compass-recheck').addEventListener('click', () => { stop(); start(); });
  window.screen.orientation?.addEventListener('change', () => { if (listening) resetHeading(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && listening) stop(); });
  return data => {
    const changed = position?.bearing !== data.bearing || position?.declination !== data.declination || position?.locationReady !== data.locationReady || position?.locatedAt !== data.locatedAt;
    position = data; if (changed) stop();
    const { bearing, declination, distanceKm } = data, valid = Number.isFinite(bearing);
    button.disabled = !valid || !Number.isFinite(declination) || !data.locationReady;
    get('qibla-location').textContent = !data.locationReady ? 'Choose your location to calculate the direction to the Kaaba on this device.' : data.locatedAt ? 'Using your saved location · refresh after travelling.' : 'Using your saved coordinates.';
    get('qibla-location-detail').textContent = data.locationReady ? [data.locatedAt ? 'Location saved: ' + new Date(data.locatedAt).toLocaleString() : 'Manually chosen coordinates', Number.isFinite(data.locationAccuracy) && data.locationAccuracy > 0 ? 'Reported location accuracy: ' + Math.round(data.locationAccuracy) + ' m' : 'Location accuracy not reported'].join(' · ') : 'No confirmed location yet.';
    get('qibla-setup').hidden = !!data.locationReady;
    get('compass-stage').hidden = !data.locationReady;
    get('compass-details').hidden = !data.locationReady;
    get('qibla-gps').classList.toggle('primary', !data.locationReady);
    get('qibla-gps').textContent = data.locationReady ? 'Refresh location' : 'Use current location';
    get('bearing').textContent = valid ? degrees(bearing) + ' true north · ' + cardinal(bearing) : 'Bearing unavailable at this location';
    get('magnetic').hidden = !valid || !Number.isFinite(declination);
    get('magnetic').textContent = valid && Number.isFinite(declination) ? degrees(bearing - declination) + ' on a magnetic compass' : '';
    get('qibla-distance').textContent = Number.isFinite(distanceKm) && distanceKm >= 1 ? new Intl.NumberFormat('en-GB', { maximumFractionDigits: 0 }).format(distanceKm) + ' km to the Kaaba' : '';
    if (!data.locationReady) announce('Location first, then start the compass. No background location tracking.');
    draw();
  };
}
