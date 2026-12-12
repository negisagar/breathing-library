'use strict';

const drawBox = (() => {
  const box = document.querySelector('.stage-box');
  const fill = box.querySelector('.box-fill canvas');
  const water = fill.getContext('2d');
  const size = fill.width;
  let lastLevel;

  function drawWater(level, seconds) {
    if (level === lastLevel && (level === 0 || level === 1)) return;
    lastLevel = level;
    water.clearRect(0, 0, size, size);
    if (level === 0) return;
    const top = (1 - level) * size;
    const fade = Math.min(1, level * 9, (1 - level) * 9);
    // Two translucent currents travel in opposite directions. A broad
    // falloff below each crest keeps the cue readable through the fill.
    for (const back of [true, false]) {
      water.beginPath();
      water.moveTo(0, top);
      for (let step = 1; step <= 48; step++) {
        const x = step / 48;
        water.lineTo(size * x, size * boxPath.wave(x, level, seconds, back));
      }
      water.strokeStyle = back ? '#ffe29c' : '#ffdc82';
      water.globalAlpha = fade * (back ? .085 : .16);
      water.lineWidth = back ? 13 : 7;
      water.stroke();
      water.lineTo(size, size);
      water.lineTo(0, size);
      water.closePath();
      const wash = water.createLinearGradient(0, top - 18, 0, size);
      wash.addColorStop(0, '#ffe8a0');
      wash.addColorStop(.32, '#ffb64662');
      wash.addColorStop(.65, '#f4ae3e42');
      wash.addColorStop(1, '#ffbc63b8');
      water.fillStyle = wash;
      water.globalAlpha = Math.min(1, 10 * level) * (back ? .085 : .16);
      water.fill();
    }
  }
  const firefly = box.querySelector('.firefly');
  const light = box.querySelector('.firefly-light');
  const wings = box.querySelectorAll('.left-wing, .right-wing');
  const trail = box.querySelector('.firefly-trail');
  const glow = box.querySelector('.box-glimmer');
  const corners = Array.from(box.querySelectorAll('.box-stars use'), (star, index) => {
    const { x, y } = boxPath.point(index);
    const position = 'translate(' + x + ' ' + y + ')';
    star.setAttribute('transform', position);
    return position;
  });
  box.querySelector('#box-edge').setAttribute('d', boxPath.edgePath);

  function lightCorner(index, ms, duration) {
    const strength = boxPath.glimmer(ms, duration);
    if (strength) {
      glow.setAttribute('transform', corners[index] + ' scale(' + (.85 + strength * .57) + ')');
      glow.setAttribute('opacity', strength);
    } else if (glow.getAttribute('opacity') !== '0') {
      glow.setAttribute('opacity', 0);
    }
  }

  const sparks = Array.from({ length: 13 }, (_, i) => {
    const spark = document.createElementNS(trail.namespaceURI, 'circle');
    spark.setAttribute('r', 2.75 - i * .145);
    spark.setAttribute('opacity', .94 - i * .072);
    trail.append(spark);
    return spark;
  });

  return ({ phase, part, cycle, elapsed, fullness }) => {
    drawBoxWind(phase, part, fullness, reducedMotion.matches);
    if (reducedMotion.matches) return;
    const edge = boxPath.progress(phase.key, 0);
    lightCorner(edge, edge === 0 && cycle === 1 ? 0 : part * phase.duration, phase.duration);
    const progress = edge + part;
    const { x, y, heading } = boxPath.point(progress);
    const clock = Math.max(0, elapsed);
    const flutter = Math.sin(clock * .033);
    drawWater(boxPath.level(y), clock / 1000);
    firefly.setAttribute('transform', 'translate(' + x + ' ' + y + ') rotate(' + heading + ')');
    light.setAttribute('opacity', .82 + .14 * Math.sin(clock / 380) + .04 * flutter);
    const opening = 'rotate(' + (-12 + 22 * flutter) + ' 0 -9)';
    for (const wing of wings) wing.setAttribute('transform', opening);

    // Space the fading light by distance, so it also follows very short holds.
    for (let i = 0; i < sparks.length; i++) {
      const behind = progress - (17 + i * 7) / 400;
      const spark = sparks[i];
      if (cycle === 1 && behind < 0) {
        spark.setAttribute('visibility', 'hidden');
        continue;
      }
      spark.removeAttribute('visibility');
      const spot = boxPath.point(behind);
      spark.setAttribute('cx', spot.x + 2.4 * Math.sin(i * 4 + clock / 470));
      spark.setAttribute('cy', spot.y + 2.4 * Math.cos(i * 9 + clock / 550));
    }
  };
})();
