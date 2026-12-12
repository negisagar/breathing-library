const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const generate = require('../scripts/version.cjs');
const read = file => fs.readFileSync(path.join(__dirname, '../docs', file), 'utf8');
const { practices, createTimeline, phaseAt, completionAt } = vm.runInNewContext(
  read('catalog.js') + read('timeline.js') + '\n({ practices, createTimeline, phaseAt, completionAt })');

test('offline manifest and deployed script URLs are up to date', () => {
  for (const [file, contents] of Object.entries(generate())) {
    assert.ok(read(file) === contents, 'Run node scripts/version.cjs to update ' + file);
  }
});

test('every practice starts a new cycle without a gap', () => {
  for (const practice of Object.values(practices)) {
    const timing = createTimeline(practice, practice.defaults);
    const last = phaseAt({ timing }, timing.cycleMs - .01);
    assert.equal(last.phase, timing.phases.at(-1));
    const next = phaseAt({ timing }, timing.cycleMs);
    assert.equal(next.phase, timing.phases[0]);
    assert.equal(next.cycle, 2);
  }
});

test('box holds are mandatory and occupy distinct edges', () => {
  const { box } = practices;
  assert.throws(() => createTimeline(box, { ...box.defaults, holdOut: 0 }), /Invalid phase/);
  const timing = createTimeline(box, { ...box.defaults, holdIn: 1, holdOut: 1 });
  assert.deepEqual([0, 4000, 5000, 9000].map(t => phaseAt({ timing }, t).phase.key),
    ['inhale', 'holdIn', 'exhale', 'holdOut']);
});

test('queued timing applies at the next cycle and timed sessions finish a full cycle', () => {
  const { circle } = practices;
  const current = {
    timing: createTimeline(circle, circle.defaults),
    pendingTiming: createTimeline(circle, { inhale: 4, exhale: 5 }, 10000, 2),
    finishAfter: 180000
  };
  assert.equal(phaseAt(current, 9999).phase.key, 'exhale');
  assert.equal(phaseAt(current, 10000).phase.duration, 4000);
  assert.equal(phaseAt(current, 10000).cycle, 2);
  assert.equal(completionAt(current), 181000);
});
