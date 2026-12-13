'use strict';

// Locations of the painted forks and the ends of the flexible boughs.
// Coordinates use the native dimensions of box-glade.webp.
function plantPines(canvas) {
  const boughs = [
    [356, 14, 501, 61], [331, 79, 431, 173], [441, 111, 579, 149],
    [247, 119, 348, 169], [250, 232, 358, 313], [269, 267, 275, 336],
    [995, 64, 893, 173], [926, 93, 791, 132], [1083, 44, 1037, 121],
    [1118, 130, 1018, 231], [1120, 265, 1036, 322],
    [138, 154, 46, 235], [1205, 167, 1295, 229]
  ];
  const ctx = canvas.getContext('2d');
  const radians = Math.PI / 180;
  let seed = 21;
  function random() {
    seed = seed * 16807 % 2147483647;
    return seed / 2147483647;
  }

  // Cache the fine needles in one small sheet. Each frame only rotates the
  // twigs around their joints, keeping the painted trunk and sky stationary.
  const sheet = document.createElement('canvas');
  const count = 16;
  sheet.width = 144 * count;
  sheet.height = 96;
  const brush = sheet.getContext('2d');
  brush.scale(2, 2);
  // Leave a gutter so rotated tips never pick up the neighbouring twig.
  brush.translate(5, 0);
  for (let k = 0; k < count; k++) {
    const length = 21 + random() * 19;
    const dark = random() < .5 ? '#182019e0' : '#2b2a1be0';
    brush.fillStyle = '#231d16';
    brush.beginPath();
    brush.moveTo(0, 23);
    brush.lineTo(length, 24);
    brush.lineTo(0, 25);
    brush.fill();
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const x = length * t;
      const reach = (1 - t * .53) * (11 + 15 * random());
      const span = reach * (.45 + random() * .55);
      const tilt = reach * (.22 + random() * .65) * (i % 2 ? -1 : 1);
      brush.fillStyle = random() < .21 ? '#59503691' : dark;
      brush.beginPath();
      brush.moveTo(x, 24);
      brush.quadraticCurveTo(x + 5, 24 + tilt * .75, x + span, 24 + tilt);
      brush.quadraticCurveTo(x + 8, 24 + tilt / 2, x + 3, 24);
      brush.fill();
    }
    brush.translate(72, 0);
  }

  const branches = boughs.map(([x, y, tipX, tipY]) => {
    const dx = tipX - x, dy = tipY - y;
    const curve = 14 * random() - 7;
    const direction = Math.atan2(dy, dx);
    const stem = new Path2D();
    stem.moveTo(0, -2);
    stem.quadraticCurveTo(dx / 2, dy / 2 + curve - 1, dx, dy);
    stem.quadraticCurveTo(dx / 2, dy / 2 + curve + 2, 0, 2);
    const twigs = Array.from({ length: 9 }, (_, i) => {
      const t = i / 10 + .1;
      const offset = i === 8 ? 0 : (i % 2 ? -1 : 1) * (26 + random() * 38);
      return {
        x: dx * t, y: dy * t + 2 * curve * t * (1 - t),
        heading: direction + offset * radians, delay: x / 146 + t * 3,
        flex: (8 + random() * 6) * radians, tile: Math.floor(random() * count)
      };
    });
    // Bound all rotations by the branch length plus the longest twig.
    const reach = Math.hypot(dx, dy) + 144;
    return { x, y, reach, stem, twigs, flex: (5 + random() * 2) * radians };
  });

  let bend, envelope, time;
  function wind(delay) {
    const gust = Math.sin(time + delay) + .28 * Math.sin(2.3 * time + delay);
    return bend - .5 + .17 * envelope * gust;
  }

  function paint() {
    if (!canvas.width || !canvas.height) return;
    const width = canvas.width, height = canvas.height;
    // The canvas covers the upper half of the scene. Use the same centred
    // cover crop as the full painting, even when the preview is very wide.
    const scale = Math.max(width / 1320, height * 2 / 742);
    const left = (width - 1320 * scale) / 2, top = height - 371 * scale;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, left, top);
    ctx.globalAlpha = .86;
    ctx.fillStyle = '#231d16';
    for (const branch of branches) {
      // Tall portrait crops often leave most of the original forest offscreen.
      if (left + (branch.x + branch.reach) * scale < 0 ||
          left + (branch.x - branch.reach) * scale > width ||
          top + (branch.y + branch.reach) * scale < 0) continue;
      ctx.save();
      ctx.translate(branch.x, branch.y);
      ctx.rotate(-branch.flex * wind(branch.x / 146));
      ctx.fill(branch.stem);
      for (const twig of branch.twigs) {
        ctx.save();
        ctx.translate(twig.x, twig.y);
        ctx.rotate(twig.heading - twig.flex * wind(twig.delay));
        ctx.drawImage(sheet, twig.tile * 144, 0, 144, 96, -5, -24, 72, 48);
        ctx.restore();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    const ratio = Math.min(devicePixelRatio, 2, 2048 / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    paint();
  }).observe(canvas);

  return (level, ripple, clock) => {
    bend = level;
    envelope = ripple;
    time = clock;
    paint();
  };
}
