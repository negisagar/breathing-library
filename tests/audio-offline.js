'use strict';

const report = document.getElementById('results');
const sampleRate = 16000;
const pad = .02;

function check(passed, message) {
  if (!passed) throw new Error(message);
}

function seeded() {
  let state = 1701;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function makeAudio(seconds, channels = 1) {
  class TestContext extends OfflineAudioContext {
    constructor() { super(channels, Math.ceil(seconds * sampleRate), sampleRate); }
    get state() { return super.state === 'suspended' ? 'running' : super.state; }
  }
  return new BreathingAudioEngine(TestContext, seeded());
}

function peak(samples, start = 0, end = samples.length) {
  let result = 0;
  for (let i = start; i < end; i++) {
    check(Number.isFinite(samples[i]), 'Non-finite rendered sample');
    result = Math.max(result, Math.abs(samples[i]));
  }
  return result;
}

function fundamental(samples, duration) {
  const center = Math.round((pad + duration / 2) * sampleRate);
  const half = sampleRate / 2;
  let winner;
  let best = 0;
  for (let hz = 126; hz <= 134; hz++) {
    let real = 0;
    let imaginary = 0;
    for (let i = -half; i < half; i++) {
      const angle = 2 * Math.PI * hz * i / sampleRate;
      real += samples[center + i] * Math.cos(angle);
      imaginary += samples[center + i] * Math.sin(angle);
    }
    const power = real ** 2 + imaginary ** 2;
    if (power > best) {
      best = power;
      winner = hz;
    }
  }
  return winner;
}

async function run() {
  let largestPeak = 0;
  for (const sound of ['bee', 'rise', 'fall']) {
    for (const duration of [2, 4, 8, 12, 20, 30]) {
      const audio = makeAudio(duration + 2 * pad);
      await audio.unlock(sound);
      audio.playPhase({ sound, duration, startAt: pad });
      const result = await audio.context.startRendering();
      const samples = result.getChannelData(0);
      const maximum = peak(samples);
      check(maximum > .001 && maximum < 10 ** (-3 / 20), sound + ' rendered level is out of range');
      largestPeak = Math.max(largestPeak, maximum);
      const before = Math.round(pad * sampleRate);
      const after = Math.round((pad + duration) * sampleRate);
      const edge = Math.round(.004 * sampleRate);
      const renderTail = Math.round(.012 * sampleRate);
      const compressorDelay = Math.round(.006 * sampleRate);
      check(
        peak(samples, 0, before) < .002 && peak(samples, after + renderTail) < .002,
        sound + ' escaped the phase at ' + duration + ' seconds'
      );
      check(
        peak(samples, before + compressorDelay, before + compressorDelay + edge) < .012 &&
        peak(samples, after + compressorDelay - edge, after + compressorDelay) < .012,
        sound + ' has an abrupt phase envelope at ' + duration + ' seconds'
      );
      if (sound === 'bee') check(fundamental(samples, duration) === 130, 'Hum pitch changed');
    }
  }
  for (const [inhale, exhale] of [[1, 2], [3, 5], [4, 12], [29, 30]]) {
    const lake = makeAudio(inhale + exhale + 2 * pad);
    await lake.unlock('rise');
    lake.setVolume(1);
    lake.playPhase({ sound: 'rise', preset: 'lake', duration: inhale, startAt: pad });
    lake.playPhase({ sound: 'fall', preset: 'lake', duration: exhale, startAt: pad + inhale });
    const samples = (await lake.context.startRendering()).getChannelData(0);
    const maximum = peak(samples);
    largestPeak = Math.max(largestPeak, maximum);
    check(maximum > .01 && maximum < 10 ** (-3 / 20), 'Lake has insufficient headroom');
    const early = Math.round((pad + inhale) * sampleRate);
    const late = Math.round((pad + inhale + exhale - .25) * sampleRate);
    check(peak(samples, late) < peak(samples, early, early + sampleRate / 2) * .4,
      'Water should soften at the end of the exhale');
  }

  // Render past every loop seam, including both stereo channels, the
  // source fade-out and a return from a spoken cue.
  for (const practice of Object.values(practices)) {
    const timing = createTimeline(practice, practice.defaults);
    const cycle = timing.cycleMs / 1000;
    const duration = cycle * Math.ceil((practice.shape === 'tide' ? 92 : 42) / cycle);
    const engine = makeAudio(duration + .1, 2);
    engine.setVolume(1);
    const scene = new Soundscape();
    const layers = await scene.prepare(engine, practice, { ambient: true, cues: true });
    const track = layers.bed;
    check(track, practice.shape + ' failed to decode');
    scene.start(engine, layers, practice.shape, 0, duration);
    if (practice.shape === 'belly') {
      check(layers.kitten, 'Kitten foley failed to decode');
      const samples = layers.kitten.getChannelData(0);
      const segment = (a, b) => peak(samples, Math.round(a*sampleRate), Math.round(b*sampleRate));
      check(segment(0, .6) < .001 && segment(1, 2.5) > .07, 'Yawn should follow the mouth');
      check(segment(3.55, 4.6) > .08 && segment(4.85, 5.4) < .001, 'Purr should settle into silence');
      check(segment(5.65, 5.9) > .04, 'Missing paw sound');
      scene.kitten({ name: 'yawn', frame: 0 }, engine);
    }
    for (let at = 0; at < duration; at += cycle) {
      for (const phase of timing.phases) {
        scene.phase(engine, practice, phase, at + phase.start / 1000, 0, true);
      }
    }
    engine.duckSpeech();
    const result = await engine.context.startRendering();
    for (let channel = 0; channel < 2; channel++) {
      const samples = result.getChannelData(channel);
      const max = peak(samples);
      check(max > .02 && max < .65, practice.shape + ' out of peak range');
      largestPeak = Math.max(largestPeak, max);
      const seam = Math.round((track.end - track.begin) * sampleRate);
      // Musical rests may span the loop. Water alone should be continuous.
      if (practice.shape === 'tide') {
        check(peak(samples, seam - 160, seam + 160) > .001, 'Water stopped at the seam');
      }
      check(max < .22, practice.shape + ' exceeds the quiet mix ceiling');
      check(peak(samples, Math.round((duration + .02) * sampleRate)) < .001, practice.shape + ' did not fade out');
    }
    await new Promise(resolve => setTimeout(resolve, 0));
    check(engine.voices.size === 0, practice.shape + ' left a voice connected');
  }

  const runLength = 30;
  const audio = makeAudio(runLength + 2 * pad);
  await audio.unlock('rise');
  for (let phase = 0; phase < 100; phase++) {
    audio.playPhase({ sound: phase % 2 ? 'fall' : 'rise', duration: .3, startAt: pad + phase * .3 });
  }
  await audio.context.startRendering();
  await new Promise(resolve => setTimeout(resolve, 0));
  check(audio.voices.size === 0, 'Voices did not clean themselves up');
  report.textContent = 'PASS\n18 rendered phases, 4 full-volume lake cycles, 6 stereo soundscapes, hum pitch 130 Hz, maximum peak ' +
    (20 * Math.log10(largestPeak)).toFixed(1) + ' dBFS.\n100 consecutive voices released.';
}

run().catch(error => {
  report.textContent = 'FAIL\n' + error.message;
});
