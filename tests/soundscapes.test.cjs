const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const src = ['catalog', 'practice-settings', 'timeline', 'soundscapes']
  .map(name => fs.readFileSync(path.join(__dirname, '../docs', name + '.js'), 'utf8')).join('\n');
const { practices, normalizedSettings, createTimeline, ambienceLevel, joinAmbience, Soundscape } =
  vm.runInNewContext(src + '\n({ practices, normalizedSettings, createTimeline, ambienceLevel, joinAmbience, Soundscape })');

test('sound is opt-in and guide cues can be turned off without losing the soundscape', () => {
  for (const practice of Object.values(practices)) {
    assert.ok(fs.statSync(path.join(__dirname, '../docs/assets', practice.shape + '.mp3')).size < 300000);
    assert.equal(normalizedSettings(practice).sound, false);
    assert.equal(normalizedSettings(practice, { sound: true }).cues, true);
    const settings = normalizedSettings(practice, { sound: true, cues: false });
    assert.equal(settings.sound, true);
    assert.equal(settings.cues, false);
    const track = new Soundscape();
    const calls = [];
    const engine = { now: 0, playPhase: info => calls.push(info) };
    track.level = { setValueAtTime() {}, linearRampToValueAtTime() {} };
    for (const phase of createTimeline(practice, settings).phases) {
      track.phase(engine, practice, phase, phase.start / 1000, 0, false);
    }
    assert.equal(calls.length, practice.shape === 'tide' ? 2 : 0);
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

test('purr fades for a yawn, comes back on settling and stays present for kneading', () => {
  const scene = new Soundscape();
  const targets = [];
  scene.purr = { setTargetAtTime: v => targets.push(v) };
  for (const action of ['yawn', 'yawn', undefined, 'knead', 'turn', undefined]) scene.kitten(action, 0);
  assert.deepEqual(targets, [.24, 1, 1, .4, 1]);
});

test('a missing track permits live cues but never enables a guide the user turned off', async () => {
  const scene = new Soundscape();
  const engine = { unlock: async () => {} };
  scene.load = async () => { throw new Error('Offline'); };
  assert.equal(await scene.prepare(engine, practices.box, { cues: true }), null);
  assert.equal(await scene.prepare(engine, practices['long-exhale'], { cues: false }), null);
  await assert.rejects(scene.prepare(engine, practices.humming, { cues: false }), /Offline/);
  await assert.rejects(scene.prepare(engine, practices.belly, { cues: true }), /Offline/);
});
