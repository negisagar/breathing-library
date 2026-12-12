'use strict';

const drawCircle = (() => {
  const orb = document.querySelector('.breath-orb');
  const aura = document.querySelector('.circle-aura');

  // The rim stays still. Only the orb and the light it casts follow the breath.
  return ({ fullness }) => {
    const level = reducedMotion.matches ? .52 : fullness;
    const scale = .49 + .51 * level;
    orb.style.transform = 'scale(' + scale + ')';
    aura.style.transform = 'scale(' + (.68 + .32 * level) + ')';
    aura.style.opacity = .38 + .62 * level;
  };
})();
