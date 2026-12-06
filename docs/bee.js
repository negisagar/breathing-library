'use strict';

const beeFlight = (() => {
  const scene = document.getElementById('bee-scene');
  const track = document.getElementById('bee-wave-track');
  const basePath = document.getElementById('bee-wave-base');
  const activePath = document.getElementById('bee-wave-active');
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  const AudioContext = window.AudioContext || window.webkitAudioContext;
  const width = 800;
  const height = 300;
  const launchX = 94;
  const cameraX = 462;
  const wavelength = 548;
  const climb = wavelength * .42;
  const crest = 76;
  const trough = 214;

  let audio;
  let buzz;
  let highlighted;

  function segment(start, ascending) {
    const length = ascending ? climb : wavelength - climb;
    const firstY = ascending ? trough : crest;
    const lastY = ascending ? crest : trough;
    const third = length / 3;
    return `M ${start} ${firstY} C ${start + third} ${firstY}, ${start + third * 2} ${lastY}, ${start + length} ${lastY}`;
  }

  const wave = [];
  for (let index = -1; index <= 2; index++) {
    const start = index * wavelength;
    wave.push(segment(start, true), segment(start + climb, false));
  }
  basePath.setAttribute('d', wave.join(' '));

  function draw(phase, part, round, elapsed, status) {
    const ascending = phase === 'inhale';
    const still = motionPreference.matches;
    const active = status === 'running';
    const finished = status === 'finished';
    const roundOffset = (round - 1) * wavelength;
    const phaseOffset = ascending ? 0 : climb;
    const phaseLength = ascending ? climb : wavelength - climb;
    const distance = roundOffset + phaseOffset + phaseLength * part;
    const camera = still ? 0 : Math.max(0, launchX + distance - cameraX);
    const visibleWave = Math.floor(camera / wavelength);
    const waveStart = (still ? 0 : round - 1 - visibleWave) * wavelength;
    const offset = launchX + visibleWave * wavelength - camera;

    track.setAttribute('transform', `translate(${offset} 0)`);
    const highlight = `${waveStart}/${phase}`;
    if (highlighted !== highlight) {
      highlighted = highlight;
      activePath.setAttribute('d', segment(waveStart + phaseOffset, ascending));
    }

    const ease = part * part * (3 - 2 * part);
    const altitude = ascending
      ? trough + (crest - trough) * ease
      : crest + (trough - crest) * ease;
    const hover = finished ? 0 : Math.sin(elapsed / 245) * 3;
    const tilt = (ascending ? -23 : 21) * Math.sin(part * Math.PI);
    scene.style.setProperty('--bee-x', `${still ? 52 : (launchX + distance - camera) / width * 100}%`);
    scene.style.setProperty('--bee-y', `${still ? 42 : (altitude - 9 + hover) / height * 100}%`);
    scene.style.setProperty('--bee-angle', `${still ? 0 : tilt}deg`);
    scene.dataset.phase = finished ? 'complete' : phase;
    scene.classList.toggle('is-flying', active && !still);
    scene.classList.toggle('is-humming', !ascending && active);
  }

  function enableSound() {
    if (!AudioContext) return;
    audio ??= new AudioContext();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  }

  function stopBuzz() {
    if (!buzz) return;
    buzz.stop();
    buzz = undefined;
  }

  function playBuzz() {
    if (audio?.state !== 'running' || document.hidden) return;
    stopBuzz();
    const start = audio.currentTime;
    const tone = audio.createOscillator();
    const volume = audio.createGain();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(169, start);
    tone.frequency.exponentialRampToValueAtTime(147, start + .38);
    volume.gain.setValueAtTime(.0001, start);
    volume.gain.exponentialRampToValueAtTime(.052, start + .08);
    volume.gain.exponentialRampToValueAtTime(.0001, start + .44);
    tone.connect(volume);
    volume.connect(audio.destination);
    tone.addEventListener('ended', () => {
      tone.disconnect();
      volume.disconnect();
      if (buzz === tone) buzz = undefined;
    }, { once: true });
    buzz = tone;
    tone.start(start);
    tone.stop(start + .46);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopBuzz();
  });

  return {
    draw,
    enableSound,
    playBuzz,
    stopBuzz,
    soundSupported: Boolean(AudioContext),
    get reducedMotion() { return motionPreference.matches; }
  };
})();
