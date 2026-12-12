const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = ['catalog', 'practice-settings', 'timeline', 'scenes/kitten', 'soundscapes']
  .map(name => fs.readFileSync(path.join(__dirname, '../docs', name + '.js'), 'utf8')).join('\n');
const { practices, normalizedSettings, createTimeline, ambienceLevel, joinAmbience, Soundscape } =
  vm.runInNewContext(src + '\n({ practices, normalizedSettings, createTimeline, ambienceLevel, joinAmbience, Soundscape })');

test('only Circle and Alternate start with chimes, and all backgrounds start off', () => {
  for (const practice of Object.values(practices)) {
    const limit = practice.shape === 'tide' ? 900000 : 300000;
    assert.ok(fs.statSync(path.join(__dirname, '../docs/assets', practice.soundFile + '.mp3')).size < limit);
    const settings = normalizedSettings(practice);
    assert.equal(settings.ambient, false);
    assert.equal(settings.cues, ['circle', 'nostril'].includes(practice.shape));
    assert.equal(settings.sound, settings.cues);
    assert.equal(normalizedSettings(practice, { ...settings, cues: false }).sound, false);
    assert.deepEqual(normalizedSettings(practice, settings), settings);
  }
});

test('a saved combined mix upgrades once and independent choices persist', () => {
  for (const practice of [practices.circle, practices.alternate]) {
    const saved = normalizedSettings(practice, { sound: true, cues: true, volume: .17 });
    assert.ok(saved.cues && !saved.ambient && saved.volume === .17);
    const both = normalizedSettings(practice, { ...saved, ambient: true });
    assert.ok(both.cues && both.ambient);
    assert.deepEqual(normalizedSettings(practice, both), both);
  }
  assert.equal(normalizedSettings(practices.humming, { sound: false, cues: true }).sound, false);
});

test('a guide alone never downloads ambience and ambience alone never adds a guide', async () => {
  for (const practice of Object.values(practices)) {
    const scene = new Soundscape();
    const calls = [];
    const engine = { now: 0, unlock: async () => {}, playPhase: info => calls.push(info) };
    scene.load = async (_, name) => { calls.push(name); return {}; };
    if (practice.cueLabel) {
      await scene.prepare(engine, practice, { ambient: false, cues: true });
      assert.deepEqual(calls, practice.shape === 'belly' ? ['kitten'] : []);
    }
    calls.length = 0;
    const settings = normalizedSettings(practice, { ambient: true, cues: false });
    assert.ok(settings.sound && settings.ambient && !settings.cues);
    await scene.prepare(engine, practice, settings);
    for (const phase of createTimeline(practice, settings).phases) {
      scene.phase(engine, practice, phase, phase.start / 1000, 0, false);
    }
    assert.deepEqual(calls, [practice.soundFile]);
  }
});

test('levels join continuously at every breath and soften for holds and humming', () => {
  for (const { shape, phases } of Object.values(practices)) {
    phases.forEach(([key], index) => {
      const next = phases[(index + 1) % phases.length][0];
      assert.equal(ambienceLevel(shape, key, 1), ambienceLevel(shape, next, 0));
      for (let i = 0; i <= 100; i++) {
        const level = ambienceLevel(shape, key, i / 100);
        assert.ok(level > 0 && level < .4);
        if (key.startsWith('hold')) assert.equal(level, ambienceLevel(shape, 'inhale', 0));
      }
    });
  }
  assert.ok(ambienceLevel('bee', 'exhale', .5) < ambienceLevel('bee', 'inhale', .5));
  assert.ok(ambienceLevel('box', 'holdOut', .5) < ambienceLevel('box', 'exhale', .5));
});

test('the overlap leads directly into the next sample in both channels', () => {
  const data = [1, -1].map(sign => Float32Array.from({ length: 600 }, (_, i) => sign * i));
  const { begin, end } = joinAmbience({ sampleRate: 100, length: 600, numberOfChannels: 2,
    getChannelData: i => data[i] });
  for (const samples of data) {
    assert.equal(Math.abs(samples[Math.round(begin * 100)] - samples[Math.round(end * 100) - 1]), 1);
  }
});

test('resuming midway through a phase restores the right level and remaining duration', () => {
  const scene = new Soundscape();
  let start, end;
  scene.level = {
    setValueAtTime: (...args) => { start = args; },
    linearRampToValueAtTime: (...args) => { end = args; }
  };
  scene.phase({ now: 15 }, practices.belly, { key: 'exhale', duration: 4000 }, 15, 2, false);
  assert.deepEqual(start, [ambienceLevel('belly', 'exhale', .5), 15]);
  assert.deepEqual(end, [ambienceLevel('belly', 'exhale', 1), 17]);
});

test('kitten sounds start at the displayed frame and never loop or replay every tick', () => {
  const scene = new Soundscape();
  const starts = [], stops = [];
  const engine = {
    running: true, now: 4, voices: new Set(),
    context: {
      createGain: () => ({ connect() {}, gain: { setValueAtTime() {}, linearRampToValueAtTime() {} } }),
      createBufferSource: () => ({
        connect() {}, addEventListener() {},
        start: (_, offset) => starts.push(offset), stop: end => stops.push(end)
      })
    }
  };
  scene.effects = {};
  scene.kitten(undefined, engine);
  scene.kitten({ name: 'yawn', frame: 12 }, engine);
  scene.kitten({ name: 'yawn', frame: 13 }, engine);
  scene.kitten(undefined, engine);
  scene.kitten({ name: 'butterfly', frame: 624 }, engine);
  scene.kitten({ name: 'knead', frame: 160 }, engine);
  scene.kitten(undefined, engine, true);
  scene.kitten(undefined, engine, true);
  scene.stopKitten();
  scene.kitten({ name: 'turn', frame: 372 }, engine);
  assert.deepEqual(starts, [.5, 160/24, 82/24]);
  assert.deepEqual(stops, [4 + 112/24, 4 + 88/24, 4 + 42/24]);
});

test('a missing file permits live cues but never enables a guide the user turned off', async () => {
  const scene = new Soundscape();
  const engine = { unlock: async () => {} };
  scene.load = async () => null;
  const both = { ambient: true, cues: true };
  const fallback = await scene.prepare(engine, practices.box, both);
  assert.equal(fallback.bed, null);
  for (const practice of [practices.humming, practices.belly, practices['long-exhale']]) {
    await assert.rejects(scene.prepare(engine, practice, { ambient: true, cues: false }), /unavailable/);
  }
});
