'use strict';

function drawCircle({ fullness }) {
  stage.style.setProperty('--circle-scale', .64 + .68 * fullness);
  stage.style.setProperty('--motion-fade', .45 + .55 * fullness);
}
