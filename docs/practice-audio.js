'use strict';

const humHarmonics = [[130, .8], [260, .22], [390, .06], [520, .015]];
const tideCutoffs = { rise: [320, 900], fall: [900, 260] };
const phaseChimes = { 'chime-in': [523.25, 783.99], 'chime-out': [392, 587.33], 'chime-hold': [440, 659.25] };

function buildBreathEnvelope(sound, duration, offset = 0, preset = 'baseline') {
  const curve = new Float32Array(256);
  for (let i = 0; i < curve.length; i++) {
    const x = Math.min(1, (offset + (duration - offset) * i / (curve.length - 1)) / duration);
    let edge = Math.max(0, Math.min(1, x * 14, (1 - x) * 14));
    if (preset === 'softened') edge *= edge * (3 - 2 * edge);
    let amplitude;
    if (sound === 'rise') amplitude = (.15 + .85 * Math.sin(x * Math.PI / 2) ** 1.4) * .85;
    else if (sound === 'fall') amplitude = (.12 + .88 * Math.cos(x * Math.PI / 2) ** 1.4) * .85;
    else amplitude = (.85 + .15 * Math.sin(Math.PI * x)) * .22;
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
    if (!this.context || this.context.state === 'closed') {
      if (!this.supported) throw new Error('Web Audio is unavailable');
      const context = new this.AudioContextClass();
      this.context = context;
      this.master = context.createGain();
      this.master.gain.value = this.muted ? 0 : this.volume;
      this.compressor = context.createDynamicsCompressor();
      this.master.connect(this.compressor);
      this.compressor.connect(context.destination);
      context.addEventListener('statechange', () => {
        if (this.context === context && context.state !== 'running') this.onInterrupted?.();
      });
    }

    const context = this.context;
    // Call resume during the input event even when a buffer still needs preparing.
    const ready = this.running ? Promise.resolve() : context.resume();
    if (Object.hasOwn(tideCutoffs, sound)) this.noise ??= this.makeNoise();
    if (sound === 'kitten') this.prepareKitten(context);
    await ready;
    if (this.context !== context || !this.running) throw new Error('Audio could not start');
  }

  makeNoise() {
    const sampleRate = this.context.sampleRate;
    const length = Math.ceil(sampleRate * 30);
    const buffer = this.context.createBuffer(1, length, sampleRate);
    const samples = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = (last + .026 * (this.random() * 2 - 1)) / 1.026;
      samples[i] = last * 5;
    }
    const blend = Math.min(length - 1, Math.ceil(sampleRate * .1));
    const delta = samples[0] - samples[length - 1];
    for (let i = 0; i < blend; i++) {
      const u = (i + 1) / blend;
      samples[length - blend + i] += delta * u * u * (3 - 2 * u);
    }
    return buffer;
  }

  prepareKitten(context) {
    if (this.kitten || this.kittenLoading) return;
    const url = './assets/kitten-meow.mp3';
    const pending = fetch(url)
      .then(response => {
        if (!response.ok) throw new Error('Kitten sound is unavailable');
        return response.arrayBuffer();
      })
      .then(bytes => context.decodeAudioData(bytes))
      .then(buffer => { if (this.context === context) this.kitten = buffer; })
      .catch(() => {})
      .finally(() => { if (this.kittenLoading === pending) this.kittenLoading = null; });
    this.kittenLoading = pending;
  }

  playPhase({ sound, duration, startAt = this.now, offset = 0, preset = 'baseline', side }) {
    if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Invalid phase duration');
    if (!Number.isFinite(startAt) || !Number.isFinite(offset) || offset < 0 || offset >= duration) {
      throw new RangeError('Invalid audio start or phase offset');
    }
    const chime = Object.hasOwn(phaseChimes, sound) ? phaseChimes[sound] : null;
    if (!chime && !['bee', 'rise', 'fall', 'kitten', 'silence'].includes(sound)) throw new RangeError('Unknown sound');
    if (sound === 'silence' || !this.running) return;

    const context = this.context;
    const start = Math.max(this.now, startAt);
    const elapsed = offset + start - startAt;
    let remaining = duration - elapsed;
    if (sound === 'kitten') {
      if (!this.kitten || elapsed > .06) return;
      remaining = Math.min(remaining, this.kitten.duration, .65);
    } else if (chime) {
      if (elapsed > .08) return;
      remaining = Math.min(remaining, .52);
    }
    if (remaining < .012) return;

    const end = start + remaining;
    const envelope = context.createGain();
    const gate = context.createGain();
    envelope.connect(gate);
    gate.connect(this.master);
    if (elapsed > .002 && sound !== 'kitten' && !chime) {
      gate.gain.setValueAtTime(0, start);
      gate.gain.linearRampToValueAtTime(1, start + Math.min(.065, remaining * .45));
    }
    if (sound === 'kitten') {
      envelope.gain.setValueAtTime(1.35, start);
      envelope.gain.setValueAtTime(1.35, end - Math.min(.075, remaining * .5));
      envelope.gain.linearRampToValueAtTime(0, end);
    } else if (chime) {
      envelope.gain.setValueAtTime(0, start);
      envelope.gain.linearRampToValueAtTime(.24, start + remaining * .16);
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
      pan.pan.value = side === 'left' ? -.65 : .65;
      gate.disconnect();
      gate.connect(pan);
      pan.connect(this.master);
      voice.nodes.push(pan);
    }

    if (sound === 'bee' || chime) {
      const pitch = side === 'left' ? .91 : side === 'right' ? 1.08 : 1;
      const tones = chime ? [[chime[0] * pitch, .88], [chime[1] * pitch, .12]] : humHarmonics;
      for (const [frequency, level] of tones) {
        const oscillator = context.createOscillator();
        const harmonic = context.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        harmonic.gain.value = level;
        oscillator.connect(harmonic);
        harmonic.connect(envelope);
        voice.nodes.push(harmonic);
        schedule(oscillator);
      }
    } else {
      const source = context.createBufferSource();
      if (sound === 'kitten') {
        source.buffer = this.kitten;
        source.connect(envelope);
        schedule(source);
      } else {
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
    }
    return { start, end };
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
    for (const voice of this.voices) {
      if (immediate || !this.running || voice.start > now || voice.end <= now) {
        for (const source of voice.sources) source.stop();
        this.disconnectVoice(voice);
      } else if (!voice.stopping) {
        voice.stopping = true;
        const cutoff = Math.min(voice.end, now + .08);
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
    const context = this.context;
    this.master?.disconnect();
    this.compressor?.disconnect();
    this.context = this.master = this.compressor = this.noise = this.kitten = this.kittenLoading = null;
    if (context && context.state !== 'closed') await context.close();
  }
}
