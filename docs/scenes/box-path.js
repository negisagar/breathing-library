'use strict';

// Each phase owns a straight run plus half of the turn at either end.
// Rotate the left edge about the centre to keep all four distances identical.
const boxPath = (() => {
  const edges = ['inhale', 'holdIn', 'exhale', 'holdOut'];
  const side = 400;
  const radius = 26;
  const straight = side - 2 * radius;
  const halfTurn = Math.PI * radius / 4;
  const length = straight + 2 * halfTurn;

  function point(progress) {
    const edge = Math.floor(progress);
    const distance = (progress - edge) * length - halfTurn;
    const run = Math.max(0, Math.min(straight, distance));
    const angle = (distance - run) / radius;
    let x = radius * (1 - Math.cos(angle));
    let y = side - radius - run - radius * Math.sin(angle);
    for (let i = 0; i < (edge + 4) % 4; i++) [x, y] = [side - y, x];
    return { x, y, heading: 90 * edge + angle * 180 / Math.PI };
  }

  // The firefly travels a little past the corner midpoint during each
  // horizontal hold. Clamp that part of the curve to keep the light steady.
  const inset = radius * (1 - Math.SQRT1_2);
  function level(y) {
    return Math.max(0, Math.min(1, (side - inset - y) / (side - 2 * inset)));
  }

  // Pin both ends of the surface to the guide. Flatten the ripples as
  // the firefly reaches a corner, independent of the time spent holding.
  function wave(x, level, seconds, back) {
    if (level <= 0 || level >= 1 || x <= 0 || x >= 1) return 1 - level;
    const u = x * Math.PI;
    const envelope = Math.sin(u) * Math.min(1, level * 9, (1 - level) * 9);
    const drift = back
      ? .038 * Math.sin(2.6 * u + seconds * 1.38) - .016
      : .049 * Math.sin(2.3 * u - seconds * 1.75) + .012 * Math.sin(4 * u + seconds);
    return 1 - level + drift * envelope;
  }

  // Match the lit stroke to the flight, including both rounded half-corners.
  const arc = 'A' + radius + ' ' + radius + ' 0 0 1 ';
  const edgePath = 'M' + inset + ' ' + (side - inset) + arc + '0 ' + (side - radius) +
    'V' + radius + arc + inset + ' ' + inset;

  // Leave the star lit long enough to emerge from behind the firefly.
  // End the glimmer before the next arrival, even with one-second holds.
  function glimmer(ms, duration) {
    const end = Math.min(duration * .9, 1450);
    const t = Math.min(1, ms / 220, (end - ms) / (end * .6));
    return t <= 0 ? 0 : t * t * (3 - 2 * t);
  }

  return { point, level, wave, edgePath, glimmer, progress: (key, part) => edges.indexOf(key) + part };
})();
