'use strict';

const nostrilBreath = document.getElementById('nostril-breath');

function drawNostril({ phase, fullness, elapsed, status }) {
  if (stage.dataset.nostrilSide !== phase.side) stage.dataset.nostrilSide = phase.side;
  if (elapsed < 0 || status !== 'running' || reducedMotion.matches) return;

  // One path, measured from the nostril outwards. The light travels its full
  // length once per breath phase, with the leading point at the moving end.
  const offset = (fullness - 1) * 100;
  nostrilBreath.style.setProperty('--air-offset', offset.toFixed(2));
}
