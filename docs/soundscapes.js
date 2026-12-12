'use strict';

// The recordings have similar integrated loudness. Vary their level with
// the phase, leaving enough space for the shorter cues and the user's voice.
function ambienceLevel(shape, key, x) {
  const rise = .5 - .5 * Math.cos(Math.PI * x);
  const full = key === 'inhale' ? rise : 1 - rise;
  const movement = Math.sin(Math.PI * x) ** 2;
  switch (shape) {
    case 'circle': return .175 + .11 * full;
    case 'box': return .15 + (key.startsWith('hold') ? 0 : .19 * movement);
    case 'bee': return .19 + (key === 'inhale' ? .095 : -.068) * movement;
    case 'tide': return .135 + .13 * full;
    case 'nostril': return .17 + .075 * movement;
    case 'belly': return .33 - .095 * full;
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

// Retain just the current decoded track. The service worker keeps compressed
// copies of previously played scenes for offline use.
class Soundscape {
  async prepare(engine, practice, settings) {
    await engine.unlock(Object.values(practice.sounds)[0]);
    try {
      return await this.load(engine.context, practice.shape);
    } catch (error) {
      // On a first offline visit the recording may not be cached yet. The
      // synthesized cues and waves still work without it.
      if (practice.shape === 'tide' || (practice.cueLabel && settings.cues)) return null;
      throw error;
    }
  }

  async load(context, shape) {
    if (this.shape === shape) return this.pending;
    this.shape = shape;
    const pending = this.pending = (async () => {
      const response = await fetch('./assets/' + shape + '.mp3');
      if (!response.ok) throw new Error('Soundscape unavailable');
      return joinAmbience(await context.decodeAudioData(await response.arrayBuffer()));
    })();
    try {
      return await pending;
    } catch (error) {
      if (this.pending === pending) this.shape = this.pending = null;
      throw error;
    }
  }

  start(engine, track, shape, elapsed, duration = Infinity) {
    this.level = this.purr = undefined;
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
    // Let a yawn interrupt the purr independently of the quilt rhythm.
    const motion = shape === 'belly' ? context.createGain() : null;
    this.purr = motion?.gain;
    this.action = undefined;
    if (motion) {
      level.connect(motion);
      motion.connect(gate);
    } else level.connect(gate);
    gate.connect(engine.master);
    const end = now + duration;
    const voice = { start: now, end, gate, release: .22,
      sources: new Set([source]), nodes: [level, gate] };
    if (motion) voice.nodes.push(motion);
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

  kitten(action, now) {
    if (!this.purr || this.action === action) return;
    this.action = action;
    const target = action === 'yawn' ? .24 : action === 'turn' ? .4 : action === 'stretch' ? .72 : 1;
    this.purr.setTargetAtTime(target, now, target === 1 ? .55 : .21);
  }

  phase(engine, practice, phase, startAt, offset, cues) {
    const duration = phase.duration / 1000;
    const { shape } = practice;
    // Piecewise ramps allow adjacent phases to meet at exactly the same
    // sample, including after an edit or a mid-phase resume.
    const start = Math.max(startAt, engine.now);
    const from = offset + start - startAt;
    if (from >= duration) return;
    for (let i = 0; this.level && i <= 20; i++) {
      const t = from + (duration - from) * i / 20;
      const value = ambienceLevel(shape, phase.key, t / duration);
      if (!i) this.level.setValueAtTime(value, start);
      else this.level.linearRampToValueAtTime(value, start + (t - from));
    }
    const sound = practice.sounds[phase.key];
    if (sound && (cues || !practice.cueLabel)) {
      engine.playPhase({ sound, duration, startAt, offset, side: phase.side,
        preset: practice.soundPreset ?? shape });
    }
  }
}
