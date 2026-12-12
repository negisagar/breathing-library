'use strict';

const drawTide = (() => {
  const canvas = document.getElementById('moonlit-lake');
  const ctx = canvas.getContext('2d');
  const { sin, cos, PI } = Math;
  const tau = 2 * PI;
  let width, height, layout, pose;
  let seed = 461;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;

  // Small reusable paintings. Only their light and position change.
  function texture(w, h, paint) {
    const tile = document.createElement('canvas');
    tile.width = w;
    tile.height = h;
    paint(tile.getContext('2d'));
    return tile;
  }

  function wash(c, x, y, w, h, colour) {
    c.save();
    c.translate(x, y);
    c.scale(w, h);
    const gradient = c.createRadialGradient(0, 0, 0, 0, 0, 1);
    gradient.addColorStop(0, colour);
    gradient.addColorStop(1, colour.slice(0, 7) + '00');
    c.fillStyle = gradient;
    c.fillRect(-1, -1, 2, 2);
    c.restore();
  }

  let moon, mist;
  const makeMoon = () => texture(224, 224, c => {
    const surface = c.createRadialGradient(95, 87, 35, 112, 112, 111);
    surface.addColorStop(0, '#fffceb');
    surface.addColorStop(.88, '#fff0c1');
    surface.addColorStop(1, '#fffcdf');
    c.beginPath();
    c.arc(112, 112, 111, 0, tau);
    c.fillStyle = surface;
    c.fill();
    c.clip();
    for (let i = 0; i < 120; i++) {
      const r = 2 + random() ** 3 * 29;
      wash(c, 220 * random(), 217 * random(), r, r * .86, '#a58c722c');
    }
  });

  const makeMist = () => texture(650, 100, c => {
    for (let i = 0; i < 55; i++) {
      const x = 105 + random() * 440;
      wash(c, x, 53 + sin(x / 66) * 8 + 14 * (random() - .5),
        40 + random() * 65, 6 + random() * 27, '#e0edef26');
    }
  });

  function sky(level, seconds) {
    moon ??= makeMoon();
    mist ??= makeMist();
    const { moonX: x, moonY: y, radius: r } = layout;
    ctx.globalAlpha = .48 + .52 * level;
    wash(ctx, x, y, r * 5.5, r * 5.5, '#ffe7a86c');
    wash(ctx, x, y, r * 2, r * 2, '#ffe7aba4');
    ctx.globalAlpha = .82 + .18 * level;
    ctx.drawImage(moon, x - r, y - r, 2 * r, 2 * r);
    ctx.globalAlpha = .41;
    ctx.drawImage(mist, width * (-.21 + .08 * sin(seconds / 6)), height * .36, width * .95, height * .14);
    ctx.globalAlpha = .48;
    ctx.drawImage(mist, width * (.18 + .09 * cos(seconds / 8)), height * .415, width * 1.1, height * .11);
    ctx.globalAlpha = 1;
  }

  function water(level, seconds) {
    const surface = height * (.778 - .268 * level);
    const strength = .28 + .72 * level;
    const amp = Math.min(width * .037, height * .039) * strength;
    const step = Math.max(3, width / 180);
    // A single shallow swell carries the breathing cue, with smaller wavelets
    // travelling at different speeds across its illuminated lip.
    function crest(x) {
      const u = x / width;
      return surface + amp * (.69 * sin(6.2 * u - seconds * .46) +
        .28 * sin(12 * u + seconds * .6) + .07 * cos(24 * u - seconds * .93));
    }
    ctx.beginPath();
    ctx.moveTo(-32, crest(0));
    ctx.lineTo(0, crest(0));
    for (let x = step; x < width; x += step) ctx.lineTo(x, crest(x));
    ctx.lineTo(width, crest(width));
    ctx.lineTo(width + 32, crest(width));
    ctx.lineTo(width + 32, height + 32);
    ctx.lineTo(-32, height + 32);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, surface - amp, 0, height);
    fill.addColorStop(0, '#80e1edab');
    fill.addColorStop(.14, '#3886b595');
    fill.addColorStop(.44, '#16457f6b');
    fill.addColorStop(1, '#04203e7a');
    ctx.save();
    ctx.clip();
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, width, height);
    for (const [depth, colour] of [[.065, '#85ebe923'], [.032, '#81eded35'], [.012, '#bafaf652']]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(2, height * depth);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = '#dcfffaca';
    ctx.lineWidth = Math.max(1, height * .0018);
    ctx.stroke();

    // Each finer wave trails the crest by a different distance. Fade the
    // smaller waves back into the painted water as the breath empties.
    ctx.save();
    ctx.clip();
    for (let i = 1; i <= 42; i++) {
      ctx.beginPath();
      const depth = i / 42;
      const start = width * (.35 + .54 * sin(i * 53 + seconds * .15));
      const length = width * (.08 + .24 * cos(i * 21) ** 2);
      const offset = height * (.006 + .34 * depth ** 1.8);
      const tint = ctx.createLinearGradient(start, 0, start + length, 0);
      tint.addColorStop(0, '#b8ebff00');
      tint.addColorStop(.5, '#b8ebff');
      tint.addColorStop(1, '#b8ebff00');
      for (let x = start; x < start + length; x += step) {
        const wave = amp * sin(11 * x / width + seconds * .64 + i) * depth;
        ctx.lineTo(x, crest(x) + offset + wave);
      }
      ctx.globalAlpha = .56 * (1 - depth) * strength;
      ctx.lineWidth = Math.max(.75, height * .0023);
      ctx.strokeStyle = tint;
      ctx.stroke();
    }
    ctx.restore();
    ripples(seconds, level, surface);
    return crest(layout.moonX);
  }

  // Two sets of shallow, perspective-flattened rings overlap and disperse.
  function ripples(seconds, level, surface) {
    if (!level) return;
    ctx.save();
    ctx.lineWidth = Math.max(.7, height * .0014);
    ctx.strokeStyle = '#bce4ff';
    for (const [x, y, offset] of [[.24, .32, .2], [.38, .45, .68]]) {
      const reach = Math.min(width * .21, height * .26);
      for (let i = 0; i < 3; i++) {
        const age = (seconds / 4.7 + offset + i / 3) % 1;
        const radius = reach * (1 - (1 - age) ** 2);
        ctx.globalAlpha = Math.sin(PI * age) * (1 - age) * level * .65;
        ctx.beginPath();
        ctx.ellipse(width * x, surface + (height - surface) * y, radius, radius * .082, 0, 0, tau);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // A narrow path of moonlight breaks into wider glints toward the viewer.
  const glints = Array.from({ length: 215 }, () => ({
    depth: random() ** 1.45, drift: random() - random(), phase: random() * tau, size: .18 + random() * .82
  }));

  function reflection(level, seconds, crest) {
    const { moonX, horizon, radius } = layout;
    const start = Math.min(horizon, crest);
    const extent = height - start;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, start, width, extent);
    ctx.clip();
    ctx.globalAlpha = .32 + level * .45;
    wash(ctx, moonX, start, radius * 2.4, extent * .94, '#ffdb9690');
    wash(ctx, moonX, start + extent * .28, radius * 1.05, extent * .64, '#ffefb388');
    for (const { depth, drift, phase, size } of glints) {
      const wobble = .35 + .65 * level;
      const shift = sin(seconds * 1.6 + phase + depth * 48) * wobble;
      const shimmer = .64 + .36 * cos(seconds * 2 + phase);
      const spread = radius * (.65 + depth * 3.3);
      const x = moonX + spread * (drift + .135 * shift);
      const y = start + extent * depth + shift * extent * .006;
      const w = radius * size * (.44 + .86 * depth) * shimmer;
      const h = Math.max(.65, height * (.00096 + .0018 * depth)) * size;
      ctx.globalAlpha = Math.min(1, (1.05 - depth) * (.55 + level * .55) * shimmer);
      ctx.fillStyle = size > .6 ? '#fff9d7' : '#ffd994';
      ctx.beginPath();
      ctx.ellipse(x, y, w, h, .023 * shift, 0, tau);
      ctx.fill();
    }
    ctx.restore();
  }

  function paint() {
    if (!pose || !width || !height) return;
    const { level, seconds } = pose;
    ctx.clearRect(0, 0, width, height);
    sky(level, seconds);
    const crest = water(level, seconds);
    reflection(level, seconds, crest);
  }

  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    const ratio = Math.min(devicePixelRatio, 2, 2048 / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    if (!width || !height) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    layout = lakeLayout(width, height);
    paint();
  }).observe(canvas);
  return state => {
    pose = lakePose(state, reducedMotion.matches);
    paint();
  };
})();
