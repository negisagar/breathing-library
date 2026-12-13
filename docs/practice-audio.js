'use strict';

const humHarmonics = [[130, .8], [260, .22], [390, .06], [520, .015]];
const tideCutoffs = { rise: [320, 900], fall: [900, 260] };
const phaseChimes = { 'chime-in': [523.25, 783.99], 'chime-out': [392, 587.33], 'chime-hold': [440, 659.25] };

// Pitch, decay and partials distinguish the three guides, even in mono.
const chimeVoices = {
  circle: { pitch: .75, length: 1.65, attack: .10, level: .075, partials: [[1,.82], [2.01,.13], [2.99,.05]] },
  box: { pitch: .75, length: .79, attack: .062, level: .058, partials: [[1,.84], [2.67,.13], [4.1,.03]] },
  nostril: { pitch: .84, length: 1.12, attack: .13, level: .086, partials: [[1,.83], [2,.14], [3,.03]] }
};

function buildBreathEnvelope(sound, duration, offset = 0, preset = 'baseline') {
  const curve = new Float32Array(256);
  for (let i = 0; i < curve.length; i++) {
    const x = Math.min(1, (offset + (duration - offset) * i / (curve.length - 1)) / duration);
    let edge = Math.max(0, Math.min(1, x * 14, (1 - x) * 14));
    // Keep the transition at high water short, even on very long breaths.
    if (preset === 'lake') {
      const ramp = Math.min(1, x * duration / .14, (1 - x) * duration / .14);
      edge = ramp * ramp * (3 - 2 * ramp);
    } else if (preset === 'bee' || preset === 'softened') edge *= edge * (3 - 2 * edge);
    let amplitude;
    if (preset === 'lake') {
      const fullness = .5 - .5 * Math.cos(x * Math.PI);
      const water = sound === 'rise' ? fullness : 1 - fullness;
      amplitude = .045 + .575 * water;
    } else if (sound === 'rise') amplitude = (.15 + .85 * Math.sin(x * Math.PI / 2) ** 1.4) * .85;
    else if (sound === 'fall') amplitude = (.12 + .88 * Math.cos(x * Math.PI / 2) ** 1.4) * .85;
    else amplitude = (.85 + .15 * Math.sin(Math.PI * x)) * .22;
    // A faint flutter only during descent. The pitch stays steady for
    // humming, and the guide recedes after the bee lands on the flower.
    if (preset === 'bee') {
      const flight = Math.max(0, 1 - x * duration / Math.min(2, duration * .58));
      const flutter = Math.sin(2 * Math.PI * 7 * x * duration);
      amplitude *= (1 + .08 * flight * flutter) * (1 - .32 * (.5 - .5 * Math.cos(Math.PI * x)));
    }
    curve[i] = edge * amplitude;
  }
  return curve;
}

class BreathingAudioEngine {
  constructor(AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext, random = Math.random) {
    this.AudioContextClass = AudioContextClass;
    this.random = random;
    this.context = null;
    this.volume = .2;
    this.muted = false;
    this.voices = new Set();
  }

  get supported() { return Boolean(this.AudioContextClass); }
  get running() { return this.context?.state === 'running'; }
  get now() { return this.context?.currentTime ?? 0; }

  async unlock(sound) {
    if (this.idleTimer !== undefined) {
      clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
    if (!this.context || this.context.state === 'closed') {
      if (!this.supported) throw new Error('Web Audio is unavailable');
      const context = new this.AudioContextClass();
      this.context = context;
      this.master = context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.compressor = context.createDynamicsCompressor();
      this.focus = context.createGain();
      this.master.connect(this.focus);
      this.focus.connect(this.compressor);
      this.compressor.connect(context.destination);
      context.addEventListener('statechange', () => {
        if (this.context === context && !this.idle && context.state !== 'running') this.onInterrupted?.();
      });
    }

    const context = this.context;
    // Call resume during the input event even when a buffer still needs preparing.
    const ready = this.running && !this.idle ? Promise.resolve() : context.resume();
    this.idle = false;
    if (Object.hasOwn(tideCutoffs, sound)) this.noise ??= this.makeNoise();
    // Some browsers leave resume() pending when no output is available.
    // Give the session a chance to offer a retry and keep its visual clock.
    if (this.running) await ready;
    else {
      let timer;
      const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Audio startup timed out')), 2500);
      });
      try {
        await Promise.race([ready, timeout]);
      } finally {
        clearTimeout(timer);
      }
    }
    if (this.context !== context || !this.running) throw new Error('Audio could not start');
  }

  makeNoise() {
    const sampleRate = this.context.sampleRate;
    const length = Math.ceil(sampleRate * 30);
    const buffer = this.context.createBuffer(1, length, sampleRate);
    const samples = buffer.getChannelData(0);
    // A low wash with irregular, overlapping little laps. Synthesize once,
    // leaving the audio thread free of per-ripple oscillators and timers.
    const swells = new Float32Array(3000); // 100 control points per second
    for (let i = 0; i < 98; i++) {
      const start = Math.floor(this.random() * swells.length);
      const span = Math.ceil(25 + 94 * this.random());
      const gain = .12 + this.random() * .49;
      for (let j = 0; j < span; j++) {
        const t = j / span;
        swells[(start + j) % swells.length] += gain * 6.75 * t * (1 - t) ** 2;
      }
    }
    let last = 0, rumble = 0;
    const low = 1 - Math.exp(-2 * Math.PI * 230 / sampleRate);
    const high = 1 - Math.exp(-2 * Math.PI * 85 / sampleRate);
    const normalise = 1 / Math.sqrt(low);
    for (let i = 0; i < length; i++) {
      last += low * (this.random() * 2 - 1 - last);
      rumble += high * (last - rumble);
      const pos = i * swells.length / length;
      const k = Math.floor(pos);
      const swell = swells[k] + (pos - k) * (swells[(k + 1) % swells.length] - swells[k]);
      const gain = .27 + .48 * swell / (1 + swell);
      samples[i] = gain * Math.tanh((last - rumble) * normalise);
    }
    const blend = Math.min(length - 1, Math.ceil(sampleRate * .005));
    for (let i = 0; i < blend; i++) {
      const u = (i + 1) / blend;
      const k = length - blend + i;
      samples[k] += (samples[0] - samples[k]) * u * u * (3 - 2 * u);
    }
    return buffer;
  }

  playPhase({ sound, duration, startAt = this.now, offset = 0, preset = 'baseline', side }) {
    if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Invalid phase duration');
    if (!Number.isFinite(startAt) || !Number.isFinite(offset) || offset < 0 || offset >= duration) {
      throw new RangeError('Invalid audio start or phase offset');
    }
    const timbre = chimeVoices[preset];
    const chime = Object.hasOwn(phaseChimes, sound) ? phaseChimes[sound] : null;
    if (!chime && !['bee', 'rise', 'fall', 'silence'].includes(sound)) throw new RangeError('Unknown sound');
    if (sound === 'silence' || !this.running) return;

    const context = this.context;
    const start = Math.max(this.now, startAt);
    const elapsed = offset + start - startAt;
    let remaining = duration - elapsed;
    if (chime) {
      if (elapsed > .08) return;
      remaining = Math.min(remaining, timbre?.length ?? .52);
    }
    if (remaining < .012) return;

    const end = start + remaining;
    const envelope = context.createGain();
    const gate = context.createGain();
    envelope.connect(gate);
    gate.connect(this.master);
    // Keep the lake wash and the guide hum behind the listener's own breath.
    const level = preset === 'lake' ? .42 : preset === 'bee' ? .225 : 1;
    gate.gain.value = level;
    if (elapsed > .002 && !chime) {
      gate.gain.setValueAtTime(0, start);
      gate.gain.linearRampToValueAtTime(level, start + Math.min(.065, remaining * .45));
    }
    if (chime) {
      envelope.gain.setValueAtTime(0, start);
      const strike = (timbre?.level ?? .24) * (sound === 'chime-hold' ? .73 : 1);
      envelope.gain.linearRampToValueAtTime(strike, start + (timbre?.attack ?? remaining * .16));
      envelope.gain.exponentialRampToValueAtTime(.001, end - remaining * .08);
      envelope.gain.linearRampToValueAtTime(0, end);
    } else {
      envelope.gain.setValueCurveAtTime(buildBreathEnvelope(sound, duration, elapsed, preset), start, remaining);
    }

    const voice = { start, end, gate, nodes: [envelope, gate], sources: new Set() };
    this.voices.add(voice);
    const schedule = (source, offsetSeconds = 0) => {
      voice.sources.add(source);
      source.addEventListener('ended', () => {
        source.disconnect();
        voice.sources.delete(source);
        if (voice.sources.size === 0) this.disconnectVoice(voice);
      }, { once: true });
      if (source.buffer) source.start(start, offsetSeconds);
      else source.start(start);
      source.stop(end);
    };

    if (chime && side && typeof context.createStereoPanner === 'function') {
      const pan = context.createStereoPanner();
      pan.pan.value = (side === 'left' ? -1 : 1) * (timbre ? .45 : .65);
      gate.disconnect();
      gate.connect(pan);
      pan.connect(this.master);
      voice.nodes.push(pan);
    }

    if (sound === 'bee' || chime) {
      const pitch = side === 'left' ? .91 : side === 'right' ? 1.08 : 1;
      let tones = humHarmonics;
      if (chime) {
        tones = timbre
          ? timbre.partials.map(([ratio, gain]) => [chime[0] * timbre.pitch * pitch * ratio, gain])
          : [[chime[0] * pitch, .88], [chime[1] * pitch, .12]];
      }
      for (const [frequency, level] of tones) {
        const oscillator = context.createOscillator();
        const harmonic = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        harmonic.gain.value = level;
        if (chime && timbre && level < .5) {
          harmonic.gain.setValueAtTime(level, start);
          harmonic.gain.exponentialRampToValueAtTime(.0001, end);
        }
        oscillator.connect(harmonic);
        harmonic.connect(envelope);
        voice.nodes.push(harmonic);
        schedule(oscillator);
      }
    } else {
      const source = context.createBufferSource();
      this.noise ??= this.makeNoise();
      source.buffer = this.noise;
      source.loop = true;
      const filter = context.createBiquadFilter();
      const [from, to] = tideCutoffs[sound];
      filter.type = 'lowpass';
      filter.Q.value = .2;
      filter.frequency.setValueAtTime(from * (to / from) ** (elapsed / duration), start);
      filter.frequency.exponentialRampToValueAtTime(to, end);
      source.connect(filter);
      filter.connect(envelope);
      voice.nodes.push(filter);
      schedule(source, this.random() * this.noise.duration);
    }
    return { start, end };
  }

  // Browser speech bypasses Web Audio. Dip only the mix underneath a cue,
  // with a bounded release even if the speech service never fires 'end'.
  duckSpeech() {
    if (!this.running) return;
    const gain = this.focus.gain;
    const now = this.now;
    gain.cancelScheduledValues(now);
    gain.setTargetAtTime(.36, now, .025);
    gain.setTargetAtTime(1, now + .84, .23);
  }

  setVolume(value) {
    if (!Number.isFinite(value)) return;
    this.volume = Math.min(1, Math.max(0, value));
    this.applyVolume();
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
    this.applyVolume();
  }

  applyVolume() {
    if (!this.master) return;
    const gain = this.master.gain;
    gain.cancelScheduledValues(this.now);
    gain.setTargetAtTime(this.muted ? 0 : this.volume, this.now, .025);
  }

  disconnectVoice(voice) {
    if (!this.voices.delete(voice)) return;
    for (const source of voice.sources) source.disconnect();
    for (const node of voice.nodes) node.disconnect();
  }

  stop(immediate = false) {
    const now = this.now;
    // Leave time for the longest fade (220 ms). A quick resume or the
    // transition from preview to session cancels the pending suspension.
    if (this.running && this.context.suspend && this.idleTimer === undefined) {
      const context = this.context;
      this.idleTimer = setTimeout(() => {
        this.idleTimer = undefined;
        if (this.context !== context || !this.running) return;
        this.idle = true;
        context.suspend().catch(() => { this.idle = false; });
      }, 350);
    }
    if (this.focus) {
      this.focus.gain.cancelScheduledValues(now);
      this.focus.gain.setTargetAtTime(1, now, .12);
    }
    for (const voice of this.voices) {
      if (immediate || !this.running || voice.start > now || voice.end <= now) {
        for (const source of voice.sources) source.stop();
        this.disconnectVoice(voice);
      } else if (!voice.stopping) {
        voice.stopping = true;
        const cutoff = Math.min(voice.end, now + (voice.release ?? .08));
        const gate = voice.gate.gain;
        if (typeof gate.cancelAndHoldAtTime === 'function') gate.cancelAndHoldAtTime(now);
        else {
          const level = gate.value;
          gate.cancelScheduledValues(now);
          gate.setValueAtTime(level, now);
        }
        gate.linearRampToValueAtTime(0, cutoff);
        for (const source of voice.sources) source.stop(cutoff);
      }
    }
  }

  async dispose() {
    this.stop(true);
    if (this.idleTimer !== undefined) clearTimeout(this.idleTimer);
    this.idleTimer = undefined;
    const context = this.context;
    this.master?.disconnect();
    this.focus?.disconnect();
    this.compressor?.disconnect();
    this.context = this.master = this.focus = this.compressor = this.noise = null;
    if (context && context.state !== 'closed') await context.close();
  }
}
