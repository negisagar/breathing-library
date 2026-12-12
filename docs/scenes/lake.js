'use strict';

// Integrate the eased breath so even the small waves come to rest at low water.
// Each complete phase adds half its duration, independent of the chosen rhythm.
function lakePose({ phase, part, elapsed, fullness }, still) {
  if (still) return { level: .45, seconds: 0 };
  if (elapsed < 0) return { level: 0, seconds: 0 };
  const direction = phase.key === 'inhale' ? -1 : 1;
  const correction = direction * phase.duration * Math.sin(Math.PI * part) / Math.PI;
  return { level: fullness, seconds: (elapsed + correction) / 2000 };
}

function lakeLayout(width, height) {
  const portrait = width < height * .9;
  return {
    moonX: width * (portrait ? .81 : .735),
    moonY: height * (portrait ? .282 : .195),
    radius: Math.min(width * .061, height * .051, 54),
    horizon: height * .535
  };
}
