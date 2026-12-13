const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function scene() {
  const reducedMotion = { matches: false };
  const values = {};
  const crest = { style: {} };
  const light = { style: { setProperty: (key, value) => { values[key] = value; } } };
  const document = {
    querySelector: selector => selector === '.quilt-crest' ? crest : light,
    getElementById: id => ({ setAttribute: (_, value) => { values[id] = value; } })
  };
  let loads = 0;
  const source = ['catalog.js', 'timeline.js', 'scenes/kitten.js', 'scenes/belly.js']
    .map(file => readFileSync(path.join(__dirname, '../docs', file), 'utf8')).join('\n');
  const { practices, createTimeline, phaseAt, breathFullness, kittenGesture, drawBelly } =
    vm.runInNewContext(source + '\ncreateKittenPlayer = playerStub; ({ practices, createTimeline, phaseAt, breathFullness, kittenGesture, drawBelly })',
      { document, reducedMotion, playerStub() { loads++; return () => null; } });

  function rhythm(inhale, exhale) {
    const timing = createTimeline(practices.belly, { inhale, exhale });
    return (elapsed, still = false) => {
      reducedMotion.matches = still;
      const { phase, start } = phaseAt({ timing }, Math.max(elapsed, 0));
      const part = (Math.max(elapsed, 0) - start) / phase.duration;
      drawBelly({ elapsed, fullness: breathFullness(phase.key, part) });
      return { ...values, lift: parseFloat(crest.style.translate.split(' ')[1]) };
    };
  }
  return { rhythm, kittenGesture, drawBelly, loads: () => loads };
}

test('only load kitten clips for a full session or a preview long enough to show a yawn', () => {
  const short = scene();
  short.drawBelly({ elapsed: 0, fullness: 0, previewDuration: 6000 });
  assert.equal(short.loads(), 0);
  short.drawBelly({ elapsed: -3000, fullness: 0 });
  assert.equal(short.loads(), 1);
  const long = scene();
  long.drawBelly({ elapsed: 0, fullness: 0, previewDuration: 7000 });
  long.drawBelly({ elapsed: 500, fullness: .1, previewDuration: 7000 });
  assert.equal(long.loads(), 1);
});

test('the quilt and flank rise and settle over both full phases', () => {
  const { rhythm } = scene();
  for (const [inhale, exhale] of [[1, 1], [3, 7], [30, 2]]) {
    const at = rhythm(inhale, exhale);
    const turn = inhale * 1000;
    assert.equal(at(0).lift, 0);
    assert.equal(at(turn).lift, -13);
    assert.equal(at(turn + exhale * 1000).lift, 0);
    for (let i = 1; i <= 100; i++) {
      const a = at(turn - i * inhale * 10);
      const b = at(turn + i * exhale * 10);
      assert.equal(a.lift, b.lift);
      assert.equal(a['kitten-flank'], b['kitten-flank']);
      assert.ok(a.lift > at(turn - (i - 1) * inhale * 10).lift);
    }
  }
});

test('ear and paw gestures are brief, separated by quiet rests and repeatable after a pause', () => {
  const { kittenGesture } = scene();
  const samples = [];
  for (let seed of [0, .15, .73]) {
    const active = [];
    const still = kittenGesture(0, seed);
    for (let slot = 0; slot < 8; slot++) {
      const start = slot * 10000;
      const moving = [];
      for (let time = start; time < start + 10000; time += 20) {
        const pose = kittenGesture(time, seed);
        if (pose.far || pose.near || pose.paw) moving.push(time);
      }
      assert.ok(moving.length > 0 && moving.length < 100);
      assert.deepEqual(kittenGesture(start, seed), still);
      assert.deepEqual(kittenGesture(start + 9999, seed), still);
      active.push(moving[0]);
    }
    samples.push(active[0]);
    assert.ok(new Set(active.map(ms => ms % 10000)).size > 1);
  }
  assert.equal(new Set(samples).size, samples.length);
  const at = scene().rhythm(4, 4);
  const poses = Array.from({ length: 400 }, (_, i) => at(i * 20));
  for (let i = 399; i >= 0; i--) assert.deepEqual(at(i * 20), poses[i]);
});

test('countdown and reduced motion keep all the scenery and kitten joints still', () => {
  const at = scene().rhythm(3, 5);
  const resting = at(-3000);
  assert.deepEqual(at(-1), resting);
  assert.notDeepEqual(at(3000), resting);
  for (let t = 0; t < 40000; t += 125) assert.deepEqual(at(t, true), resting);
  assert.notDeepEqual(at(3000), resting);
});

const { kittenAction, kittenClips } = vm.runInNewContext(
  readFileSync(path.join(__dirname, '../docs/scenes/kitten.js'), 'utf8') + '\n({ kittenAction, kittenClips })');

test('all four actions use consecutive frames and leave space to rest between clips', () => {
  for (const seed of [0, .23, .78]) {
    let end = 0;
    for (let slot = 0; slot < 8; slot++) {
      const clip = kittenClips[slot % 4];
      const offset = slot * 20000;
      const frames = new Set();
      let first;
      for (let t = offset; t < offset + 20000; t += 20) {
        const action = kittenAction(t, seed);
        if (!action) continue;
        first ??= t;
        end = t;
        assert.equal(action.name, clip.name);
        assert.ok(action.depth >= 0 && action.depth <= 1);
        frames.add(action.frame);
      }
      assert.ok(first >= offset + 5000 && end < offset + 18000);
      assert.deepEqual([...frames], Array.from({ length: clip.frames }, (_, i) => clip.start + i));
    }
  }
});

test('each action blends in and out on the session clock, including between frames', () => {
  kittenClips.forEach((clip, slot) => {
    const start = slot * 20000 + 7500 + 2300 * Math.sin(slot * 4.1);
    const at = ms => kittenAction(start + ms, 0);
    const duration = clip.frames * 1000 / 24;
    assert.equal(at(-1), null);
    assert.equal(at(0).mix, 0);
    assert.equal(at(10).frame, at(30).frame);
    assert.ok(at(10).mix > 0 && at(10).mix < at(30).mix);
    assert.equal(at(125).mix, .5);
    assert.equal(at(250).mix, 1);
    assert.equal(at(duration - 500).mix, 1);
    assert.ok(at(duration - 100).mix < at(duration - 200).mix);
    assert.ok(at(duration - 1).mix < .001);
    assert.equal(at(duration + 1), null);
    assert.equal(at(125).mix, .5);
  });
});

test('the yawn fits the preview and the countdown stays still', () => {
  assert.equal(kittenAction(-1, .5), null);
  assert.equal(kittenAction(0, .5), null);
  assert.equal(kittenAction(2000, .5, 6000), null);
  assert.equal(kittenAction(900, .5, 8000).frame, 0);
  assert.equal(kittenAction(2000, .5, 8000).name, 'yawn');
  assert.equal(kittenAction(6400, .5, 8000), null);
  assert.equal(kittenAction(28500, .5, 60000), null);
});

test('motion selection varies by session and can be restored at the exact pause time', () => {
  const before = kittenAction(8300, 0);
  assert.equal(before.name, 'yawn');
  assert.equal(kittenAction(8300, .25), null);
  kittenAction(1800, 0, 8000);
  assert.deepEqual(kittenAction(8300, 0), before);
});

test('the butterfly visits once after ten breaths without interrupting a gesture', () => {
  for (const at of [20000, 70000, 80000, 120000]) {
    for (const seed of [0, .25, .6]) {
      const visit = ms => kittenAction(ms, seed, 0, at);
      const frames = new Set();
      let last;
      for (let t = at - 1000; t < at + 90000; t += 20) {
        const action = visit(t);
        if (t < at) assert.deepEqual(action, kittenAction(t, seed));
        if (action?.name === 'butterfly') {
          assert.ok(t >= at);
          if (!frames.size) assert.equal(last, null);
          else assert.equal(last?.name, 'butterfly');
          frames.add(action.frame);
        }
        if (action && !last && t > at) assert.ok(action.mix < .05);
        last = action;
      }
      assert.deepEqual([...frames], Array.from({ length: 226 }, (_, i) => 564 + i));
    }
  }
  assert.equal(kittenAction(80000, 0, 0, 80000).mix, 0);
  assert.equal(kittenAction(83000, 0, 100000, 80000), null);
});
