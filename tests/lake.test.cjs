const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const scripts = ['catalog.js', 'timeline.js', 'scenes/lake.js', 'practice-audio.js'];
const { practices, createTimeline, phaseAt, breathFullness, lakePose, lakeLayout, buildBreathEnvelope } =
  vm.runInNewContext(scripts.map(file => readFileSync(path.join(__dirname, '../docs', file), 'utf8')).join('\n') +
    '\n({ practices, createTimeline, phaseAt, breathFullness, lakePose, lakeLayout, buildBreathEnvelope })');
const practice = practices['long-exhale'];

function sample(timing, elapsed, still = false) {
  const { phase, start } = phaseAt({ timing }, elapsed);
  const part = (elapsed - start) / phase.duration;
  return lakePose({ phase, part, elapsed, fullness: breathFullness(phase.key, part) }, still);
}

test('the lake follows the full inhale and exhale and settles at the turn', () => {
  for (const [inhale, exhale] of [[1, 2], [3, 5], [4, 12], [29, 30]]) {
    const timing = createTimeline(practice, { inhale, exhale });
    const peak = inhale * 1000;
    const end = timing.cycleMs;
    const at = ms => sample(timing, ms);
    assert.equal(at(0).level, 0);
    assert.equal(at(peak).level, 1);
    assert.equal(at(end).level, 0);
    assert.equal(at(end).seconds, end / 2000);
    for (let t = 10; t <= end; t += 10) {
      const before = at(t - 10), now = at(t);
      assert.ok(t <= peak ? now.level > before.level : now.level < before.level);
      assert.ok(now.seconds > before.seconds && now.seconds - before.seconds <= .01);
    }
    assert.ok(at(end).seconds - at(end - 100).seconds < .001);
    assert.ok(at(peak).seconds - at(peak - 100).seconds > .09);
  }
});

test('a queued rhythm preserves the ripple clock and reduced motion keeps the scene still', () => {
  const timing = createTimeline(practice, practice.defaults);
  const next = createTimeline(practice, { inhale: 2, exhale: 8 }, timing.cycleMs, 2);
  assert.deepEqual(sample(timing, timing.cycleMs), sample(next, next.origin));
  const still = sample(timing, 0, true);
  for (const ms of [500, 3000, 6000, 9750]) assert.deepEqual(sample(timing, ms, true), still);
  assert.deepEqual(lakePose({ elapsed: -1000 }), sample(timing, 0));
});

test('the moon stays visible above the lake in portraits, landscapes and previews', () => {
  for (const [w, h] of [[320, 568], [390, 844], [568, 320], [1440, 900], [280, 110], [480, 110]]) {
    const { moonX, moonY, radius, horizon } = lakeLayout(w, h);
    assert.ok(moonX - radius > w * .64 && moonX + radius < w);
    assert.ok(moonY > radius && moonY + radius < horizon);
  }
});

test('the lake sound follows the breath with bounded peaks and silent edges', () => {
  assert.equal(practice.soundPreset, 'lake');
  for (const duration of [1, 3, 5, 12, 30]) {
    const rise = buildBreathEnvelope('rise', duration, 0, practice.soundPreset);
    const fall = buildBreathEnvelope('fall', duration, 0, practice.soundPreset);
    for (const curve of [rise, fall]) {
      assert.equal(curve[0], 0);
      assert.equal(curve.at(-1), 0);
      assert.ok(curve.every(gain => gain >= 0 && gain <= .621));
    }
    assert.ok(fall[32] > fall[128] && fall[128] > fall[224]);
    assert.ok(rise[32] < rise[128] && rise[128] < rise[224]);
  }
});
