import test from 'node:test';
import assert from 'node:assert/strict';
import { setupCompass } from '../public/compass.js';

class Element extends EventTarget {
  text = ''; writes = 0; hidden = false; dataset = {}; attributes = new Map();
  style = { setProperty() {} }; classList = { toggle() {} };
  set textContent(value) { this.text = value; this.writes++; }
  get textContent() { return this.text; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  getAttribute(name) { return this.attributes.get(name); }
}

test('live compass guidance announces changes, not every sensor sample', () => {
  const original = Object.fromEntries(['window', 'document'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  const elements = new Map();
  const element = id => { if (!elements.has(id)) elements.set(id, new Element()); return elements.get(id); };
  const document = Object.assign(new EventTarget(), { getElementById: element, hidden: false });
  const window = Object.assign(new EventTarget(), {
    screen: { orientation: new EventTarget() },
    AkhlaqNative: { compass() {}, qiblaAligned() {} },
  });
  Object.assign(globalThis, { document, window });
  try {
    const update = setupCompass();
    update({ bearing: 110, declination: 0, distanceKm: 5000, locationReady: true });
    element('compass').dispatchEvent(new Event('click'));
    const send = detail => {
      const event = new Event('akhlaq-heading'); event.detail = detail; window.dispatchEvent(event);
    };
    const sample = { magneticHeading: 0, accuracyStatus: 3, headingAccuracy: 5, beta: 0, gamma: 0, screenRotation: 0 };
    send(sample);
    const guidance = element('compass-note');
    assert.match(guidance.textContent, /Turn slowly right/);
    const firstWrites = guidance.writes;
    for (let index = 0; index < 20; index++) send(sample);
    assert.equal(guidance.writes, firstWrites, 'identical guidance must not repeatedly mutate the live region');
    send({ issue: 'interference' });
    assert.match(guidance.textContent, /magnetic interference/);
    assert.equal(guidance.writes, firstWrites + 1, 'new guidance must still be announced');
    send({ issue: 'interference' });
    assert.equal(guidance.writes, firstWrites + 1);
    element('compass').dispatchEvent(new Event('click'));
    assert.equal(element('compass').getAttribute('aria-pressed'), 'false');
  } finally {
    // Stop pending sensor timers even if an assertion fails.
    document.hidden = true; document.dispatchEvent(new Event('visibilitychange'));
    for (const [key, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  }
});
