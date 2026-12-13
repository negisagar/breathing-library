'use strict';

(() => {
  const root = document.documentElement;
  const toggle = document.getElementById('theme-toggle');

  function applyTheme(dusk) {
    // Leave the alternate picture out of the initial page requests.
    const template = document.getElementById('dusk-view');
    if (dusk && template) {
      const picture = template.content.querySelector('picture');
      picture.querySelector('img').addEventListener('load', () => picture.classList.add('ready'), { once: true });
      template.replaceWith(picture);
    }
    root.dataset.theme = dusk ? 'dusk' : 'dawn';
    document.getElementById('theme-color').content = dusk ? '#111a24' : '#101c18';
    toggle.setAttribute('aria-label', dusk ? 'Switch to dawn' : 'Switch to dusk');
    toggle.querySelector('span').textContent = dusk ? 'Dawn' : 'Dusk';
  }

  applyTheme(readPreference('theme') === 'dusk');
  toggle.addEventListener('click', () => {
    root.classList.add('theme-ready');
    applyTheme(root.dataset.theme !== 'dusk');
    writePreference('theme', root.dataset.theme);
  });

  // Small transparent branches pivot around the painted forks. Draw the
  // needles once so the browser can animate each cluster as a single layer.
  function makeSprig(name, seed) {
    const canvas = document.createElement('canvas');
    canvas.className = 'sprig sprig-' + name;
    canvas.width = 288;
    canvas.height = 216;
    const pen = canvas.getContext('2d');
    pen.scale(3, 3);
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    function stem(x, y, dx, dy, width, colour) {
      pen.beginPath();
      pen.moveTo(x, y);
      pen.lineTo(x + dx, y + dy);
      pen.strokeStyle = colour;
      pen.lineWidth = width;
      pen.stroke();
    }
    stem(96, 0, -68, 40, 1.6, '#242217');
    for (let i = 1; i <= 10; i++) {
      const x = 96 - i * 6.6;
      const y = i * 3.9;
      const dx = i % 2 ? -8 : -22;
      const dy = i % 2 ? 16 + random() * 9 : 6;
      stem(x, y, dx, dy, 1, '#26261d');
      for (let j = 0; j < 34; j++) {
        const t = j / 34;
        const length = (1 - t * .38) * (5 + random() * 8);
        const angle = Math.atan2(dy, dx) + (random() - .5) * 2.3;
        stem(x + dx * t, y + dy * t, length * Math.cos(angle), length * Math.sin(angle),
          .55 + random() * .87, random() < .2 ? '#4b4829b8' : '#18231abd');
      }
    }
    return canvas;
  }

  const valley = document.querySelector('.hero-landscape');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function syncPines() {
    if (valley.classList.contains('in-view') && !motion.matches && !valley.querySelector('.sprig')) {
      valley.append(makeSprig('a', 17), makeSprig('b', 33), makeSprig('c', 47));
    }
  }
  motion.addEventListener('change', syncPines);
  new IntersectionObserver(([entry]) => {
    valley.classList.toggle('in-view', entry.isIntersecting);
    syncPines();
  }).observe(valley);
})();
