'use strict';

function drawTide({ fullness }) {
  stage.style.setProperty('--breath-level', fullness.toFixed(4));
}
