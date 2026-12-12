const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');
const scripts = ['catalog.js', 'timeline.js', 'scenes/box-path.js'];
const { boxPath, breathFullness, createTimeline, practices, phaseAt } = vm.runInNewContext(
  scripts.map(file => readFileSync(path.join(__dirname, '../docs', file), 'utf8')).join('\n') +
    '\n({ boxPath, breathFullness, createTimeline, practices, phaseAt })');

function sample(timing, elapsed) {
  const { phase, start } = phaseAt({ timing }, elapsed);
  const part = (elapsed - start) / phase.duration;
  return { key: phase.key, part };
}

test('unequal circle timings still reach the rim and return continuously', () => {
  const timing = createTimeline(practices.circle, { inhale: 3, exhale: 7 });
  function at(time) {
    const { key, part } = sample(timing, time);
    return breathFullness(key, part);
  }
  assert.equal(at(0), 0);
  assert.equal(at(3000), 1);
  assert.equal(at(10000), 0);
  for (let i = 0; i <= 100; i++) {
    assert.ok(Math.abs(at(30 * i) - at(10000 - 70 * i)) < 1e-10);
  }
  assert.ok(at(2999) > .99999 && at(3001) > .99999);
  assert.ok(at(9999) < .00001);
});

test('each box edge gets exactly its own phase, even with one-second holds', () => {
  const timing = createTimeline(practices.box, { inhale: 3, holdIn: 1, exhale: 6, holdOut: 2 });
  const midpoints = [[1500, 0, 200], [3500, 200, 0], [7000, 400, 200], [11000, 200, 400]];
  for (const [ms, x, y] of midpoints) {
    const { key, part } = sample(timing, ms);
    const point = boxPath.point(boxPath.progress(key, part));
    assert.ok(Math.hypot(point.x - x, point.y - y) < 1e-8);
  }
});

test('light in the box remains full or empty for the entire corresponding hold', () => {
  for (const [key, level] of [['holdIn', 1], ['holdOut', 0]]) {
    for (let i = 0; i <= 100; i++) {
      const { y } = boxPath.point(boxPath.progress(key, i / 100));
      assert.ok(Math.abs(boxPath.level(y) - level) < 1e-10);
    }
  }
});

test('the firefly and its trail round all corners without jumping or reversing', () => {
  let before = boxPath.point(-.3);
  for (let i = -299; i <= 4000; i++) {
    const after = boxPath.point(i / 1000);
    const step = Math.hypot(before.x - after.x, before.y - after.y);
    assert.ok(step > .388 && step < .39);
    assert.ok(Math.abs(after.heading - before.heading) < 1);
    before = after;
  }
  const start = boxPath.point(0);
  assert.equal(before.x, start.x);
  assert.equal(before.y, start.y);
  assert.equal(before.heading - start.heading, 360);
});

test('each corner glimmers once and fades before the next star', () => {
  for (const duration of [1000, 2000, 4000, 15000, 30000]) {
    const brightness = ms => boxPath.glimmer(ms, duration);
    assert.equal(brightness(0), 0);
    assert.ok(brightness(100) > 0);
    assert.equal(brightness(250), 1);
    assert.ok(brightness(550) > 0);
    assert.equal(brightness(Math.min(1500, duration)), 0);
    assert.equal(brightness(duration), 0);
    for (let t = 250; t < duration; t += 25) {
      assert.ok(brightness(t) >= brightness(t + 25));
    }
  }
});

test('Box wind moves the grass and pines on each breath and rests throughout both holds', () => {
  const grass = [];
  const frames = [];
  const document = {
    querySelector: () => ({}),
    querySelectorAll: () => [{ append() {} }, { append() {} }],
    createElementNS(_, tag) {
      const element = { style: {}, append() {}, setAttribute() {} };
      if (tag === 'g') grass.push(element);
      return element;
    }
  };
  const draw = vm.runInNewContext(
    readFileSync(path.join(__dirname, '../docs/scenes/box-wind.js'), 'utf8') + '\ndrawBoxWind',
    { document, plantPines: () => (...pose) => frames.push(pose) });
  const timing = createTimeline(practices.box, { inhale: 3, holdIn: 1, exhale: 6, holdOut: 15 });
  function at(ms, still = false) {
    const { phase, start } = phaseAt({ timing }, ms);
    const part = (ms - start) / phase.duration;
    draw(phase, part, breathFullness(phase.key, part), still);
    return grass.map(group => group.style.transform);
  }
  for (const [start, hold, end] of [[0, 3000, 4000], [4000, 10000, 25000]]) {
    const initial = at(start);
    const [firstBend] = frames.at(-1);
    const middle = at((start + hold) / 2);
    assert.notDeepEqual(initial, middle);
    assert.notEqual(firstBend, frames.at(-1)[0]);
    const settled = at(hold);
    assert.notDeepEqual(middle, settled);
    assert.equal(frames.at(-1)[1], 0);
    const count = frames.length;
    for (let t = hold + 100; t <= end; t += 100) assert.deepEqual(at(t), settled);
    assert.equal(frames.length, count);
  }
  at(1500);
  const fixed = at(1500, true);
  assert.equal(frames.at(-1)[1], 0);
  const count = frames.length;
  for (const ms of [3000, 7900, 14500]) assert.deepEqual(at(ms, true), fixed);
  assert.equal(frames.length, count);
});

test('both waves move between the sides and flatten at the holds', () => {
  for (const back of [true, false]) {
    const wave = (x, level, t) => boxPath.wave(x, level, t, back);
    assert.notEqual(wave(.4, .5, 1), wave(.4, .5, 2));
    for (let i = 0; i <= 100; i++) {
      const u = i / 100;
      assert.equal(wave(0, u, i), 1 - u);
      assert.equal(wave(1, u, i), 1 - u);
      assert.equal(wave(u, 0, i), 1);
      assert.equal(wave(u, 1, i), 0);
      for (const level of [.01, .12, .55, .91, .99]) {
        const y = wave(u, level, i);
        assert.ok(y >= 0 && y <= 1);
      }
    }
  }
});

test('Alternate Nostril starts with six seconds on each of the four phases', () => {
  const { alternate } = practices;
  const timing = createTimeline(alternate, alternate.defaults);
  assert.equal(timing.cycleMs, 24000);
  assert.ok(timing.phases.every(phase => phase.duration === 6000));
});
