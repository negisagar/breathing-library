'use strict';

const nostrilBreath = document.getElementById('nostril-breath');
const airWaves = document.getElementById('air-waves');

function drawNostril({ phase, fullness, part, elapsed, status }) {
  if (stage.dataset.nostrilSide !== phase.side) stage.dataset.nostrilSide = phase.side;
  if (elapsed < 0 || status !== 'running' || reducedMotion.matches) return;

  // Shift both gradients along the airflow. Longer breaths get more waves,
  // with the same soft start and finish on either side of the face.
  const waves = Math.max(1, Math.round(phase.duration / 1500));
  const distance = fullness * waves;
  airWaves.setAttribute('gradientTransform', `translate(${32 * distance} ${-24 * distance})`);
  nostrilBreath.style.setProperty('--air-opacity', (.18 + .82 * Math.sin(Math.PI * part)).toFixed(3));
}
