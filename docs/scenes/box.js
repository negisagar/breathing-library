'use strict';

const drawBox = (() => {
  const box = document.querySelector('.stage-box');
  const fill = box.querySelector('.box-fill');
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
    drawBoxGrass(phase, part, fullness, reducedMotion.matches);
    if (reducedMotion.matches) return;
    const edge = boxPath.progress(phase.key, 0);
    lightCorner(edge, edge === 0 && cycle === 1 ? 0 : part * phase.duration, phase.duration);
    const progress = edge + part;
    const { x, y, heading } = boxPath.point(progress);
    const clock = Math.max(0, elapsed);
    const flutter = Math.sin(clock * .033);
    fill.style.transform = 'scaleY(' + boxPath.level(y) + ')';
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
