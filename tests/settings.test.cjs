const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../docs/practice-settings.js'), 'utf8');
function loadSettings(localStorage) {
  return vm.runInNewContext(
    source + '\n({ normalizedSettings, practiceRoute, shareHash, linkedTimings, readPreference, writePreference });',
    { URLSearchParams, localStorage }
  );
}

test('old or malformed settings retain defaults and validate linked timing per practice', () => {
  const { normalizedSettings, practiceRoute, linkedTimings } = loadSettings();
  const tide = { shape: 'tide', defaults: { inhale: 3, exhale: 5 }, soundLabel: 'Tide' };
  const saved = normalizedSettings(tide, { inhale: 5, exhale: 4, minutes: 2, volume: Infinity, spoken: 'yes' });
  assert.equal(saved.exhale, 6);
  assert.equal(saved.minutes, 0);
  assert.equal(saved.volume, .2);
  assert.equal(saved.spoken, false);

  const { id, query } = practiceRoute('#humming-bee?in=29&ex=28&hi=15&volume=0');
  assert.equal(id, 'humming');
  const linked = linkedTimings(tide, saved, query);
  assert.equal(linked.inhale, 29);
  assert.equal(linked.exhale, 30);
  assert.equal(linked.holdIn, undefined);
  assert.equal(linked.volume, .2);
  assert.equal(saved.inhale, 5);
});

test('share links preserve timing values and omit personal playback settings', () => {
  const { shareHash } = loadSettings();
  const box = { shape: 'box', defaults: { inhale: 4, exhale: 4, holdIn: 4, holdOut: 4 } };
  assert.equal(shareHash('box', box, { inhale: 7, exhale: 8, holdIn: 0, holdOut: 2, muted: true, minutes: 3 }),
    '#box?in=7&ex=8&hi=1&ho=2');
});

test('preferences survive storage round trips and tolerate denied storage', () => {
  const store = new Map();
  const { writePreference, readPreference } = loadSettings({
    getItem: key => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: key => store.delete(key)
  });
  writePreference('box', { inhale: 7 });
  assert.equal(readPreference('box').inhale, 7);
  writePreference('box', null);
  assert.equal(readPreference('box'), null);
  const denied = loadSettings(undefined);
  assert.doesNotThrow(() => denied.writePreference('box', {}));
  assert.equal(denied.readPreference('box'), null);
});

test('linked defaults, independent timings and legacy box holds', () => {
  const { normalizedSettings, linkedTimings } = loadSettings();
  const box = { shape: 'box', defaults: { inhale: 4, exhale: 4, holdIn: 4, holdOut: 4 } };
  const defaults = normalizedSettings(box);
  assert.equal(defaults.linked, true);
  assert.equal(normalizedSettings(box, { linked: false }).linked, false);
  assert.equal(normalizedSettings(box, { holdOut: 0 }).holdOut, 1);
  const legacy = linkedTimings(box, defaults, new URLSearchParams('in=7&ex=5&hi=0&ho=0'));
  assert.equal(legacy.linked, false);
  assert.deepEqual([legacy.inhale, legacy.holdIn, legacy.exhale, legacy.holdOut], [7, 1, 5, 1]);
  assert.equal(normalizedSettings({ shape: 'bee', defaults: { inhale: 4, exhale: 4 } }).linked, false);
});
