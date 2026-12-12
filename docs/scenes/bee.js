'use strict';

const drawBee = (() => {
  const canvas = document.getElementById('bee-meadow');
  const ctx = canvas.getContext('2d');
  const blooms = document.getElementById('bee-flowers');
  const body = document.getElementById('bee-body');
  const wing = document.getElementById('bee-wing');
  const tau = Math.PI * 2;
  const { sin, cos } = Math;
  let width, height, current;

  // Positions of the pollen centres within the three paintings, in tile widths.
  // Leave room for the blue petals that cross the last tile boundary.
  const centres = [[.53, .127, 0], [.50, .106, 0], [.525, .099, -.025]];

  function bloom(type, x, y, size, angle, dip) {
    const [cx, cy, offset] = centres[type];
    const tile = blooms.naturalWidth / 3;
    const left = (type + offset) * tile;
    const crop = type === 1 ? .975 : 1;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    // Bend the stem by the contact displacement, keeping its base planted.
    const length = Math.max(size * 1.86, height - y + 12);
    const top = size * .52;
    ctx.drawImage(blooms, left, 0, tile * crop, tile * .52,
      -cx * size, -cy * size, size * crop, top);
    const joint = top - cy * size;
    const stem = length - joint;
    ctx.transform(1, 0, -dip / stem, 1, 0, 0);
    ctx.drawImage(blooms, left, tile * .52, tile * crop, tile * 1.48,
      -cx * size, joint - .6, size * crop, stem + .6);
    ctx.restore();
  }

  function halo(x, y, radius, opacity) {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, 'rgba(255, 208, 105, ' + opacity + ')');
    glow.addColorStop(1, 'rgba(255, 177, 79, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function grain(x, y, radius, light) {
    ctx.globalAlpha = Math.min(1, light);
    ctx.fillStyle = '#ffe196';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fill();
    if (radius > 1.25) {
      ctx.fillStyle = '#fff8cf';
      ctx.fillRect(x - .5, y - radius * 2, 1, radius * 4);
      ctx.fillRect(x - radius * 2, y - .5, radius * 4, 1);
    }
    ctx.globalAlpha = 1;
  }

  // Sample the path at earlier times. There is no line or geometry ahead of the bee.
  function pollen(pose, pointAt, foot, size, clock) {
    const { time, inhale, descent, facing, hum } = pose;
    const span = Math.min(1380, inhale * .8);
    if (time < descent + span) {
      for (let i = 0; i < 44; i++) {
        const age = (clock / span + i / 44) % 1;
        const t = time - age * span;
        if (t <= -inhale || t >= descent) continue;
        const flight = beeFlight.path(t, inhale, descent);
        const point = pointAt(flight, clock - age * span);
        const dust = (1 - age) * Math.min(1, flight.lift * 5);
        const spread = size * (.035 + age * .16);
        grain(point.x - facing * size * .37 + spread * sin(i * 19),
          point.y - size * .18 + spread * cos(i * 7) + age * size * .23,
          (.55 + (i % 7) * .23) * Math.min(1.25, size / 55), dust * (.77 + .23 * cos(clock / 106 + i)));
      }
    }
    if (!hum) return;
    // A small, sparse release around the stamens while the bee hums.
    for (let i = 0; i < 12; i++) {
      const age = ((time - descent) / 1850 + i / 12) % 1;
      grain(foot.x + size * (.24 + age * .84) * sin(i * 17 + age * .8),
        foot.y - size * age * (.55 + .58 * Math.abs(cos(i))),
        size * (.012 + .006 * (i % 3)), .85 * hum * sin(age * Math.PI));
    }
  }

  function bee(x, y, size, pose, clock) {
    const { facing, wings, lift, hum, turn } = pose;
    const direction = turn < .5 ? -facing : facing;
    const flutter = sin(clock * .05);
    const vibration = hum * sin(clock * .081);
    const pitch = (pose.time < 0 ? -.32 : .32) * sin(lift * Math.PI);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(direction * size * (1 - .46 * sin(turn * Math.PI)), size);
    ctx.rotate(.065 + pitch + .032 * vibration);
    // The feet anchor the body. The near and far wings open from the thorax.
    function drawWing(far) {
      ctx.save();
      ctx.translate(.072, -.395);
      ctx.rotate(-.39 + wings * (.46 + .34 * flutter) + (far ? .14 : 0));
      ctx.scale(far ? .82 : 1, .48 + wings * (.4 + .22 * flutter));
      ctx.globalAlpha = far ? .64 : .87;
      ctx.drawImage(wing, -.61, -.31, .63, .33);
      ctx.restore();
    }
    drawWing(true);
    ctx.drawImage(body, -.49, -.508, 1, .538);
    drawWing(false);
    ctx.restore();
  }

  function paint() {
    if (!current || !width || !height || ![body, wing, blooms].every(img => img.naturalWidth)) return;
    const { phase, part, cycle, elapsed } = current;
    const still = reducedMotion.matches || elapsed < 0;
    const clock = still ? 0 : elapsed;
    const pose = beeFlight.pose(phase, part, cycle, still);
    const { from, to, travel, lift, load, hum } = pose;
    const preview = canvas.closest('#setup-art') !== null;
    const size = Math.min(width * .126, height * (preview ? .175 : .137), 106);
    const flowerSize = Math.min(size * 2.28, width * .249);
    const peaks = [.683, !preview && height < 430 ? .71 : .765, .654];
    const crest = height * (preview ? .462 : .405) + size * .31;
    ctx.clearRect(0, 0, width, height);

    // A soft, shallow foreground shifts slightly as the eye follows the flight.
    const pan = (from + (to - from) * travel - 1) * size;
    if (!preview) {
      ctx.globalAlpha = .54;
      for (const [type, x, y, scale, lean] of [
        [1, .045, .81, .44, -.16], [2, .115, .9, .63, .16],
        [0, .94, .82, .47, .15], [1, .865, .88, .35, -.12]
      ]) {
        bloom(type, x * width - pan * .12, y * height, flowerSize * scale, lean, 0);
      }
      ctx.globalAlpha = 1;
    }

    const flowers = peaks.map((level, i) => {
      const weight = (i === (travel < .5 ? from : to)) ? load : 0;
      const sway = still ? 0 : sin(clock / 1720 + i * 2.4) * .034;
      const dip = size * (sway - .055 * weight);
      const x = width * (.206 + i * .294) + dip;
      const y = height * level + size * (.092 * weight + .01 * sway);
      const angle = [-.096, .065, .082][i] + sway + weight * .037;
      bloom(i, x, y, flowerSize * (i === 1 ? .87 : 1), angle, dip);
      if (weight) {
        halo(x, y, size * .98, weight * (.18 + .19 * hum));
        ctx.fillStyle = 'rgba(79, 38, 16, ' + .3 * weight + ')';
        ctx.beginPath();
        ctx.ellipse(x, y + .034 * size, size * .28, size * .046, angle, 0, tau);
        ctx.fill();
      }
      return { x, y };
    });
    const start = flowers[from], end = flowers[to];
    function pointAt(flight, at) {
      const { travel, lift } = flight;
      const base = start.y + (end.y - start.y) * travel;
      const hover = lift * size;
      return {
        x: start.x + (end.x - start.x) * travel + hover * .081 * sin(at / 367),
        y: base + (crest - base) * lift + hover * (.048 * sin(at / 201) + .023 * cos(at / 96))
      };
    }
    const foot = pointAt(pose, clock);
    if (!still) pollen(pose, pointAt, foot, size, clock);
    halo(foot.x, foot.y - size * .25, size * .78, .13 + lift * .14);
    bee(foot.x, foot.y, size, pose, clock);
  }

  // A single canvas handles all moving parts. Resize only on layout changes.
  new ResizeObserver(([entry]) => {
    ({ width, height } = entry.contentRect);
    if (!width || !height) {
      canvas.width = canvas.height = 0;
      return;
    }
    const ratio = Math.min(devicePixelRatio, 2, 2400 / Math.max(width, height));
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    paint();
  }).observe(canvas);
  for (const img of [body, wing, blooms]) img.addEventListener('load', paint);
  return state => {
    current = state;
    paint();
  };
})();
