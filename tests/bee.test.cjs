const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const scripts = ['catalog.js', 'timeline.js', 'scenes/bee-flight.js'];
const { beeFlight, createTimeline, humming, phaseAt } = vm.runInNewContext(
  scripts.map(file => readFileSync(path.join(__dirname, '../docs', file), 'utf8')).join('\n') +
    '\n({ beeFlight, createTimeline, humming: practices.humming, phaseAt })');

function flight(settings = humming.defaults) {
  const timing = createTimeline(humming, settings);
  return (elapsed, still = false) => {
    const { phase, start, cycle } = phaseAt({ timing }, elapsed);
    return beeFlight.pose(phase, (elapsed - start) / phase.duration, cycle, still);
  };
}

test('the default flight crests as the hum starts and folds its wings after landing', () => {
  const at = flight();
  assert.equal(at(0).wings, 0);
  assert.equal(at(500).wings, 1);
  assert.equal(at(3000).lift, 1);
  assert.equal(at(3000).travel, .5);
  assert.ok(at(4800).lift > 0);
  assert.equal(at(5000).lift, 0);
  assert.equal(at(5000).travel, 1);
  assert.equal(at(5500).wings, 0);
  assert.equal(at(7500).hum, 1);
  assert.ok(at(7750).hum > 0 && at(7750).hum < 1);
  assert.equal(at(8000).hum, 0);
});

test('additional exhale time extends the visit on the flower', () => {
  const normal = flight();
  const long = flight({ inhale: 3, exhale: 12 });
  for (const ms of [3000, 3400, 4600, 5000]) {
    assert.equal(long(ms).travel, normal(ms).travel);
    assert.equal(long(ms).lift, normal(ms).lift);
  }
  for (const ms of [6000, 8500, 12000, 14500]) {
    assert.equal(long(ms).travel, 1);
    assert.equal(long(ms).lift, 0);
    assert.equal(long(ms).hum, 1);
  }
});

test('each cycle departs from the previous landing across the full slider range', () => {
  for (const inhale of [1, 3, 30]) {
    for (const exhale of [1, 5, 30]) {
      const at = flight({ inhale, exhale });
      const period = (inhale + exhale) * 1000;
      const visited = new Set();
      for (let i = 1; i <= 4; i++) {
        const start = (i - 1) * period;
        const next = i * period;
        visited.add(at(start).from);
        assert.equal(at(next - 1).to, at(next).from);
        assert.equal(at(next - 1).lift, 0);
        assert.equal(at(next).load, 1);
        assert.ok(at(next - 200).hum > 0);
        let travel = 0;
        for (let t = start; t < next; t += 50) {
          const pose = at(t);
          assert.ok(Object.values(pose).every(Number.isFinite));
          assert.ok(pose.travel >= travel && pose.travel <= 1);
          travel = pose.travel;
        }
      }
      assert.equal(visited.size, 3);
    }
  }
});

test('reduced motion keeps a single resting pose as cues change', () => {
  const at = flight();
  for (const ms of [1000, 3100, 6100, 9000, 16800]) {
    assert.deepEqual(at(ms, true), at(0, true));
  }
});
