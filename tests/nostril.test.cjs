const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function guide(inhale, exhale) {
  const stage = { dataset: {} };
  const reducedMotion = { matches: false };
  const style = new Map();
  const elements = {
    'nostril-breath': { style: { setProperty: style.set.bind(style) } },
    'air-waves': { setAttribute: style.set.bind(style) }
  };
  const document = { getElementById: id => elements[id] };
  const scripts = ['catalog.js', 'timeline.js', 'scenes/nostril.js'];
  const { practices, createTimeline, phaseAt, breathFullness, drawNostril } = vm.runInNewContext(
    scripts.map(file => readFileSync(path.join(__dirname, '../docs', file), 'utf8')).join('\n') +
    '\n({ practices, createTimeline, phaseAt, breathFullness, drawNostril })', { stage, document, reducedMotion });
  const timing = createTimeline(practices.alternate, { inhale, exhale });

  return (elapsed, status = 'running', still = false) => {
    style.clear();
    reducedMotion.matches = still;
    const time = Math.max(elapsed, 0);
    const { phase, start } = phaseAt({ timing }, time);
    const part = (time - start) / phase.duration;
    drawNostril({ phase, part, fullness: breathFullness(phase.key, part), elapsed, status });
    const transform = style.get('gradientTransform');
    const offset = transform && Number(transform.match(/translate\(([^ ]+)/)[1]);
    return { label: phase.label, side: stage.dataset.nostrilSide, offset, opacity: style.get('--air-opacity') };
  };
}

test('the lit nostril changes only at the start of each exhale, with no extra pause', () => {
  const at = guide(3, 7);
  for (const [start, end, label, side] of [
    [0, 3000, 'Inhale left', 'left'], [3000, 10000, 'Exhale right', 'right'],
    [10000, 13000, 'Inhale right', 'right'], [13000, 20000, 'Exhale left', 'left'],
    [20000, 23000, 'Inhale left', 'left']
  ]) {
    for (const ms of [start, end - 1]) {
      assert.equal(at(ms).side, side);
      assert.equal(at(ms).label, label);
    }
  }
});

test('the waves drift inward on each inhale and outward on each exhale', () => {
  for (const [inhale, exhale] of [[1, 1], [3, 9], [30, 2]]) {
    const at = guide(inhale, exhale);
    const half = (inhale + exhale) * 1000;
    for (const start of [0, half]) {
      const turn = start + inhale * 1000;
      assert.equal(at(start).offset, 0);
      assert.ok(at(turn).offset > 0);
      for (let i = 1; i <= 100; i++) {
        // At the exact turn the other nostril starts its own wave pattern.
        const a = start + (i - 1) * inhale * 10;
        const b = turn + (i - 1) * exhale * 10;
        assert.ok(at(a + inhale * 10 - 1).offset > at(a).offset);
        assert.ok(at(b + exhale * 10 - 1).offset < at(b).offset);
      }
    }
  }
});

test('airflow fades at each turn and longer breaths carry more waves', () => {
  const at = guide(3, 9);
  assert.ok(at(1500).opacity > at(0).opacity);
  assert.ok(at(7500).opacity > at(3000).opacity);
  assert.ok(at(7500).offset > at(1500).offset);
  assert.equal(at(0).opacity, at(3000).opacity);
});

test('countdown, pause, completion and reduced motion skip wave updates', () => {
  const at = guide(4, 4);
  assert.equal(at(-1).offset, undefined);
  assert.equal(at(5678, 'paused').offset, undefined);
  assert.equal(at(5678, 'finished').offset, undefined);
  assert.deepEqual(at(5678, 'running', true), { label: 'Exhale right', side: 'right', offset: undefined, opacity: undefined });
  assert.deepEqual(at(15000, 'running', true), { label: 'Exhale left', side: 'left', offset: undefined, opacity: undefined });
});
