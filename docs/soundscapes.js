'use strict';

// Leave space between sparse notes. The lake has its own natural rhythm.
function ambienceLevel(shape, key, x) {
  const rise = .5 - .5 * Math.cos(Math.PI * x);
  const full = key === 'inhale' ? rise : 1 - rise;
  const movement = Math.sin(Math.PI * x) ** 2;
  switch (shape) {
    case 'circle': return .037 + .008 * full;
    case 'box': return .026 + (key.startsWith('hold') ? 0 : .009 * movement);
    case 'bee': return .047 + (key === 'inhale' ? .008 : -.009) * movement;
    case 'tide': return .26;
    case 'nostril': return .037 + .006 * movement;
    case 'belly': return .043 - .006 * full;
  }
}

// Crossfade after decoding. Exclude a little encoder padding on either side.
// The last sample leads into the first sample *after* the overlap on repeat.
function joinAmbience(buffer) {
  const pad = Math.round(.08 * buffer.sampleRate);
  const overlap = Math.round(1.2 * buffer.sampleRate);
  const end = buffer.length - pad;
  if (end <= pad + 2 * overlap) throw new Error('Soundscape is too short');
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < overlap; i++) {
      const angle = i / (overlap - 1) * Math.PI / 2;
      const k = end - overlap + i;
      data[k] = data[k] * Math.cos(angle) + data[pad + i] * Math.sin(angle);
    }
  }
  return { buffer, begin: (pad + overlap) / buffer.sampleRate, end: end / buffer.sampleRate };
}

// Keep only the current practice decoded. The two kitten layers share
// a cache, but either can be selected without downloading the other.
class Soundscape {
  async prepare(engine, practice, settings) {
    await engine.unlock();
    const { shape } = practice;
    const effects = shape === 'belly' && settings.cues;
    if (!settings.ambient && !effects) return null;
    if (shape !== this.shape) {
      this.shape = shape;
      this.files = new Map();
    }
    const [bed, kitten] = await Promise.all([
      settings.ambient ? this.load(engine.context, practice.soundFile) : null,
      effects ? this.load(engine.context, 'kitten') : null
    ]);
    // Local chimes and the bee hum still work if an optional file is offline.
    if (!bed && !kitten && !(settings.cues && practice.cueLabel && !effects)) {
      throw new Error('Soundscape unavailable');
    }
    return { bed, kitten };
  }

  load(context, name) {
    const files = this.files;
    if (!files.has(name)) {
      const pending = fetch('./assets/' + name + '.mp3')
        .then(response => {
          if (!response.ok) throw new Error('Soundscape unavailable');
          return response.arrayBuffer();
        })
        .then(bytes => context.decodeAudioData(bytes))
        .then(buffer => name === 'kitten' ? buffer : joinAmbience(buffer))
        .catch(() => {
          files.delete(name);
          return null;
        });
      files.set(name, pending);
    }
    return files.get(name);
  }

  start(engine, layers, shape, elapsed, duration = Infinity) {
    this.level = undefined;
    this.stopKitten();
    this.effects = layers?.kitten;
    const track = layers?.bed;
    if (!track) return;
    const { context, now } = engine;
    const source = context.createBufferSource();
    source.buffer = track.buffer;
    source.loop = true;
    source.loopStart = track.begin;
    source.loopEnd = track.end;
    const level = context.createGain();
    level.gain.value = ambienceLevel(shape, 'inhale', 0);
    const gate = context.createGain();
    gate.gain.setValueAtTime(0, now);
    gate.gain.linearRampToValueAtTime(1, now + Math.min(1.1, duration / 3));
    source.connect(level);
    level.connect(gate);
    gate.connect(engine.master);
    const end = now + duration;
    const voice = { start: now, end, gate, release: .22,
      sources: new Set([source]), nodes: [level, gate] };
    engine.voices.add(voice);
    source.addEventListener('ended', () => engine.disconnectVoice(voice), { once: true });
    source.start(now, track.begin + elapsed % (track.end - track.begin));
    if (Number.isFinite(end)) {
      gate.gain.setValueAtTime(1, end - Math.min(1, duration / 3));
      gate.gain.linearRampToValueAtTime(0, end);
      source.stop(end);
    }
    this.level = level.gain;
  }

  stopKitten() {
    this.effects = this.action = undefined;
    this.nextPurr = 0;
  }

  // The one-shot effects use the same offsets as the animation. Start at
  // the displayed frame so restoring a pause never repeats a yawn or paw.
  kitten(action, engine, still = false) {
    if (!this.effects || !engine.running) return;
    if (still) {
      // No visible paw or mouth movement. Play just the curled-up purr
      // at the end of the first clip, at most once every 30 seconds.
      if (engine.now < this.nextPurr) return;
      this.nextPurr = engine.now + 30;
      action = { name: 'yawn', frame: 82 };
    } else {
      if (this.action === action?.name) return;
      this.action = action?.name;
      if (!action) return;
    }
    const clip = kittenClips.find(item => item.name === action.name);
    if (!clip) return; // The butterfly visit is silent.
    const remaining = (clip.start + clip.frames - action.frame) / 24;
    const { context, now } = engine;
    const source = context.createBufferSource();
    source.buffer = this.effects;
    const gate = context.createGain();
    const end = now + remaining;
    const edge = Math.min(.06, remaining / 3);
    gate.gain.setValueAtTime(0, now);
    gate.gain.linearRampToValueAtTime(.087, now + edge);
    gate.gain.setValueAtTime(.087, end - edge);
    gate.gain.linearRampToValueAtTime(0, end);
    source.connect(gate);
    gate.connect(engine.master);
    const voice = { start: now, end, gate, sources: new Set([source]), nodes: [gate] };
    engine.voices.add(voice);
    source.addEventListener('ended', () => engine.disconnectVoice(voice), { once: true });
    source.start(now, action.frame / 24);
    source.stop(end);
  }

  phase(engine, practice, phase, startAt, offset, cues) {
    const duration = phase.duration / 1000;
    const { shape } = practice;
    // Piecewise ramps allow adjacent phases to meet at exactly the same
    // sample, including after an edit or a mid-phase resume.
    const start = Math.max(startAt, engine.now);
    const from = offset + start - startAt;
    if (from >= duration) return;
    for (let i = 0; this.level && shape !== 'tide' && i <= 20; i++) {
      const t = from + (duration - from) * i / 20;
      const value = ambienceLevel(shape, phase.key, t / duration);
      if (!i) this.level.setValueAtTime(value, start);
      else this.level.linearRampToValueAtTime(value, start + (t - from));
    }
    const sound = practice.sounds[phase.key];
    if (sound && cues) {
      engine.playPhase({ sound, duration, startAt, offset, side: phase.side,
        preset: shape });
    }
  }
}
