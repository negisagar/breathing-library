'use strict';

function drawNostril({ phase, fullness, part }) {
  if (stage.dataset.nostrilSide !== phase.side) stage.dataset.nostrilSide = phase.side;
  stage.style.setProperty('--nostril-fullness', fullness.toFixed(4));
  stage.style.setProperty('--flow-opacity', (.55 + .35 * Math.sin(Math.PI * part)).toFixed(3));
}
