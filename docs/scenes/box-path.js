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

  return { point, level, progress: (key, part) => edges.indexOf(key) + part };
})();
