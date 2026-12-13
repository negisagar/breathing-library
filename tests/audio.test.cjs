const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

function parameter(value = 1) {
  return {
    value,
    events: [],
    setValueAtTime(...args) { this.events.push(['value', ...args]); },
    setValueCurveAtTime(...args) { this.events.push(['curve', ...args]); },
    linearRampToValueAtTime(...args) { this.events.push(['linear', ...args]); },
    exponentialRampToValueAtTime(...args) { this.events.push(['exponential', ...args]); },
    setTargetAtTime(...args) { this.events.push(['target', ...args]); },
    cancelScheduledValues() {},
    cancelAndHoldAtTime() {}
  };
}

function node(extra = {}) {
  return {
    ...extra,
    connect(next) { this.next = next; },
    disconnect() { this.disconnected = true; },
    addEventListener(name, callback) { this[name] = callback; },
    start(at, offset) { this.started = [at, offset]; },
    stop(at) { this.stopped = at; }
  };
}

class MockAudioContext {
  state = 'suspended';
  currentTime = 10;
  sampleRate = 1000;
  destination = node();
  nodes = [];
  addEventListener() {}
  async resume() { this.state = 'running'; }
  async close() { this.state = 'closed'; }
  record(extra) {
    const result = node(extra);
    this.nodes.push(result);
    return result;
  }
  createGain() { return this.record({ gain: parameter() }); }
  createDynamicsCompressor() { return this.record({}); }
  createOscillator() { return this.record({ frequency: parameter() }); }
  createBufferSource() { return this.record({ playbackRate: parameter() }); }
  createBiquadFilter() { return this.record({ frequency: parameter(), Q: parameter() }); }
  createBuffer(channels, length, rate) {
    const data = new Float32Array(length);
    return { channels, duration: length / rate, getChannelData: () => data };
  }
}

function loadEngine(timers = {}) {
  const source = fs.readFileSync(path.join(__dirname, '../docs/practice-audio.js'), 'utf8');
  return vm.runInNewContext(source + '\n({ BreathingAudioEngine, buildBreathEnvelope });', { AudioContext: MockAudioContext, ...timers });
}

function audioWithTimers(Context = MockAudioContext) {
  const pending = new Map();
  const { BreathingAudioEngine } = loadEngine({
    setTimeout(callback, delay) { pending.set(delay, callback); return delay; },
    clearTimeout(id) { pending.delete(id); }
  });
  return { audio: new BreathingAudioEngine(Context), pending };
}

test('pausing lets the sound fade before suspension and quick resumes cancel the timer', async () => {
  const { audio, pending } = audioWithTimers();
  await audio.unlock();
  const context = audio.context;
  context.suspend = async () => { context.state = 'suspended'; };
  audio.stop();
  assert.ok(pending.has(350));
  assert.equal(audio.running, true);
  await audio.unlock();
  assert.equal(pending.size, 0);
  audio.stop();
  pending.get(350)();
  assert.equal(audio.running, false);
  await audio.unlock();
  assert.equal(audio.running, true);
  assert.equal(audio.context, context);
});

test('a stalled audio device times out and can be retried', async () => {
  class BlockedContext extends MockAudioContext {
    resume() { return new Promise(() => {}); }
  }
  const { audio, pending } = audioWithTimers(BlockedContext);
  const attempt = audio.unlock();
  pending.get(2500)();
  await assert.rejects(attempt, /timed out/);
  assert.equal(pending.size, 0);
  audio.context.resume = MockAudioContext.prototype.resume;
  await audio.unlock();
  assert.equal(audio.running, true);
});

test('baseline gain is normalized, duration independent and zero at both edges', () => {
  const { buildBreathEnvelope } = loadEngine();
  for (const sound of ['bee', 'rise', 'fall']) {
    const baseline = buildBreathEnvelope(sound, 2);
    for (const duration of [2, 4, 8, 12, 20, 30]) {
      const curve = buildBreathEnvelope(sound, duration);
      assert.deepEqual(curve, baseline);
      assert.equal(curve[0], 0);
      assert.equal(curve.at(-1), 0);
      assert.ok(curve.every(value => Number.isFinite(value) && value >= 0));
    }
    const resumed = buildBreathEnvelope(sound, 29, 16.4);
    assert.ok(resumed.every(Number.isFinite));
    assert.equal(resumed.at(-1), 0);
    const softened = buildBreathEnvelope(sound, 8, 0, 'softened');
    assert.notDeepEqual(softened, baseline);
    assert.equal(softened[127], baseline[127]);
  }
});

test('hum harmonics and tide filters remain fixed as duration changes', async () => {
  const { BreathingAudioEngine } = loadEngine();
  const audio = new BreathingAudioEngine(MockAudioContext, () => .54);
  assert.equal(audio.running, false);
  await audio.unlock('rise');
  const context = audio.context;
  const noise = audio.noise;
  assert.equal(noise.channels, 1);
  assert.equal(noise.duration, 30);
  assert.equal(noise.getChannelData(0)[0], noise.getChannelData(0).at(-1));

  for (const duration of [2, 4, 8, 12, 20, 30]) {
    const startAt = context.currentTime + .1;
    for (const sound of ['bee', 'rise', 'fall']) {
      const before = context.nodes.length;
      const result = audio.playPhase({ sound, duration, startAt });
      assert.equal(result.end, startAt + duration);
      const added = context.nodes.slice(before);
      if (sound === 'bee') {
        const tones = added.filter(item => item.type === 'sine');
        assert.deepEqual(tones.map(tone => tone.frequency.value), [130, 260, 390, 520]);
      } else {
        const filter = added.find(item => item.type === 'lowpass');
        const [from, to] = sound === 'rise' ? [320, 900] : [900, 260];
        assert.equal(filter.Q.value, .2);
        assert.deepEqual(filter.frequency.events, [['value', from, startAt], ['exponential', to, startAt + duration]]);
        const player = added.find(item => item.buffer === noise);
        assert.equal(player.playbackRate.value, 1);
        assert.equal(player.loop, true);
      }
      for (const voice of audio.voices) for (const source of voice.sources) source.ended();
      assert.equal(audio.voices.size, 0);
    }
  }
  assert.equal(audio.context, context);
});

test('nostril chimes are short, use stereo when available, and differ in mono', async () => {
  const { BreathingAudioEngine } = loadEngine();
  class StereoContext extends MockAudioContext {
    createStereoPanner() { return this.record({ pan: parameter() }); }
  }
  for (const AudioContext of [StereoContext, MockAudioContext]) {
    const audio = new BreathingAudioEngine(AudioContext);
    await audio.unlock('chime-in');
    const { context } = audio;
    const pitches = [];
    for (const [side, pan] of [['left', -.65], ['right', .65]]) {
      const before = context.nodes.length;
      const result = audio.playPhase({ sound: 'chime-in', side, duration: 30, startAt: 10.1 });
      assert.equal(result.end, 10.1 + .52);
      const nodes = context.nodes.slice(before);
      const panner = nodes.find(item => item.pan);
      assert.equal(panner?.pan.value, AudioContext === StereoContext ? pan : undefined);
      pitches.push(nodes.find(item => item.type === 'sine').frequency.value);
    }
    assert.notEqual(...pitches);
    assert.equal(audio.playPhase({ sound: 'chime-hold', duration: 4, offset: .5 }), undefined);
    audio.stop(true);
    assert.equal(audio.voices.size, 0);
  }
});

test('resume reuses the audio context after an interruption', async () => {
  const { BreathingAudioEngine } = loadEngine();
  const audio = new BreathingAudioEngine();
  await audio.unlock('chime-in');
  const context = audio.context;
  for (const state of ['suspended', 'interrupted']) {
    context.state = state;
    await audio.unlock('chime-in');
    assert.equal(audio.context, context);
    assert.equal(audio.running, true);
  }
});

test('validation, silence, continuation, volume, and stop release the graph', async () => {
  const { BreathingAudioEngine } = loadEngine();
  const audio = new BreathingAudioEngine();
  for (const duration of [0, -2, NaN, Infinity]) {
    assert.throws(() => audio.playPhase({ sound: 'bee', duration }), /Invalid phase duration/);
  }
  assert.throws(() => audio.playPhase({ sound: 'bee', duration: 4, startAt: Infinity }), /Invalid audio start/);
  assert.throws(() => audio.playPhase({ sound: 'bee', duration: 4, offset: 4 }), /Invalid audio start/);
  await audio.unlock('fall');
  const { context } = audio;
  audio.playPhase({ sound: 'silence', duration: 4 });
  assert.equal(audio.voices.size, 0);
  const continued = audio.playPhase({ sound: 'fall', duration: 8, offset: 3 });
  assert.equal(continued.end, context.currentTime + 5);
  const filter = context.nodes.find(item => item.type === 'lowpass');
  assert.ok(Math.abs(filter.frequency.events[0][1] - 900 * (260 / 900) ** (3 / 8)) < .001);

  audio.setVolume(.4);
  audio.setMuted(true);
  assert.deepEqual(audio.master.gain.events.at(-1), ['target', 0, 10, .025]);
  audio.setMuted(false);
  assert.deepEqual(audio.master.gain.events.at(-1), ['target', .4, 10, .025]);
  audio.playPhase({ sound: 'bee', duration: 2, startAt: 10.1 });
  audio.stop();
  audio.stop();
  assert.equal(audio.voices.size, 1);
  const [active] = audio.voices;
  assert.equal(active.gate.gain.events.at(-1)[2], 10.08);
  context.state = 'suspended';
  audio.stop(true);
  assert.equal(audio.voices.size, 0);
  assert.ok(context.nodes.filter(item => item.started).every(item => item.disconnected));
  await audio.dispose();
  assert.equal(context.state, 'closed');
});

test('spoken cues briefly lower the mix without changing the volume preference', async () => {
  const { BreathingAudioEngine } = loadEngine();
  const audio = new BreathingAudioEngine();
  await audio.unlock();
  audio.setVolume(.42);
  audio.duckSpeech();
  assert.equal(audio.volume, .42);
  assert.deepEqual(audio.focus.gain.events, [['target', .36, 10, .025], ['target', 1, 10.84, .23]]);
  audio.stop();
  assert.deepEqual(audio.focus.gain.events.at(-1), ['target', 1, 10, .12]);
});

test('production chimes have distinct decays and stay inside short phases', async () => {
  const { BreathingAudioEngine } = loadEngine();
  const audio = new BreathingAudioEngine();
  await audio.unlock();
  for (const [preset, length] of [['circle', 1.65], ['box', .79], ['nostril', 1.12]]) {
    for (const duration of [1, 5]) {
      const { end } = audio.playPhase({ sound: 'chime-in', duration, preset });
      assert.equal(end, 10 + Math.min(duration, length));
    }
  }
  audio.stop(true);
  assert.equal(audio.voices.size, 0);
});
