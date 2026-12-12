'use strict';

const drawBee = (() => {
  const scene = document.getElementById('bee-scene');
  const track = document.getElementById('bee-wave-track');
  const shape = document.getElementById('bee-wave-shape');
  const wake = document.getElementById('bee-wake');
  const pollen = document.getElementById('bee-pollen');
  const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  // Coordinates use the same 800 × 300 viewBox as the trail.
  const wavelength = 548;
  const climb = wavelength * .42;
  const crest = 105;
  const trough = 212;
  const launchX = 126;
  const followDistance = 305;

  function segment(start, length, from, to) {
    return `M ${start} ${from} C ${start + length / 3} ${from}, ${start + 2 * length / 3} ${to}, ${start + length} ${to}`;
  }

  const wave = [];
  for (let i = -1; i <= 2; i++) {
    const start = i * wavelength;
    wave.push(segment(start, climb, trough, crest), segment(start + climb, wavelength - climb, crest, trough));
  }
  shape.setAttribute('d', wave.join(' '));
  const grains = Array.from({ length: 7 }, (_, i) => {
    const grain = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    grain.setAttribute('r', (.65 + i % 3 * .25).toString());
    pollen.append(grain);
    return grain;
  });

  function altitudeAt(distance) {
    const x = (distance % wavelength + wavelength) % wavelength;
    const rising = x < climb;
    const t = rising ? x / climb : (x - climb) / (wavelength - climb);
    const ease = t * t * (3 - 2 * t);
    return rising ? trough + (crest - trough) * ease : crest + (trough - crest) * ease;
  }

  function glide(t) {
    // Briefly ease through both turns, including when the two phase lengths differ.
    const edge = .12;
    if (t < edge) return t * t / (2 * edge * (1 - edge));
    if (t > 1 - edge) return 1 - (1 - t) ** 2 / (2 * edge * (1 - edge));
    return (t - edge / 2) / (1 - edge);
  }

  function draw(phase, part, round, elapsed, status) {
    const rising = phase === 'inhale';
    const still = motionPreference.matches;
    const t = glide(part);
    const distance = still ? climb * .55 : (round - 1) * wavelength
      + (rising ? climb * t : climb + (wavelength - climb) * t);
    // Follow gradually as the bee flies away from the launching point.
    const screenX = still ? 360 : launchX + followDistance * (1 - Math.exp(-distance / followDistance));
    const camera = distance + launchX - screenX;
    const offset = launchX - camera % wavelength;
    const localX = screenX - offset;
    const clock = Math.max(0, elapsed);
    const flutter = still ? .5 : .5 + .5 * Math.sin(clock * .026);
    const hover = still ? 0 : 1.1 * Math.sin(clock / 285);
    const tilt = still ? -7 : 3 + (rising ? -19 : 23) * Math.sin(t * Math.PI);
    track.setAttribute('transform', `translate(${offset.toFixed(3)} 0)`);
    wake.setAttribute('gradientTransform', `translate(${(localX - 138).toFixed(3)} 0)`);
    scene.style.setProperty('--bee-x', screenX / 8 + '%');
    scene.style.setProperty('--bee-y', (altitudeAt(distance) - 3 + hover) / 3 + '%');
    scene.style.setProperty('--bee-angle', tilt.toFixed(2) + 'deg');
    scene.style.setProperty('--wing-angle', (1 + flutter * 20).toFixed(2) + 'deg');
    scene.style.setProperty('--wing-open', (.54 + flutter * .52).toFixed(3));

    pollen.setAttribute('opacity', still || elapsed < 0 || status === 'finished' ? '0' : '1');
    if (still || elapsed < 0 || status === 'finished') return;
    grains.forEach((grain, i) => {
      const age = (clock / 1720 + i / grains.length) % 1;
      const x = localX - 12 - age * 86;
      const spread = Math.sin(i * 2.4 + age * 2.2) * (2 + 7 * age);
      grain.setAttribute('cx', x.toFixed(2));
      grain.setAttribute('cy', (altitudeAt(x) + spread - 2).toFixed(2));
      grain.setAttribute('opacity', (.58 * Math.sin(Math.PI * age)).toFixed(3));
    });
  }

  return ({ phase, part, cycle, elapsed, status }) => draw(phase.key, part, cycle, elapsed, status);
})();
