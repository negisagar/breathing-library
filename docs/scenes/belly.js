'use strict';

const drawBelly = (() => {
  const moundLift = document.getElementById('mound-lift');
  const meadowSeeds = document.getElementById('belly-seeds');
  const landingRipples = document.getElementById('belly-ripples');
  const kittenPosition = document.getElementById('kitten-position');
  const kittenFrames = document.getElementById('kitten-frames');
  const kittenShadow = document.getElementById('kitten-shadow');
  const kittenCast = document.getElementById('kitten-cast');
  const kittenContact = document.getElementById('kitten-contact');
  const kittenPenumbra = document.getElementById('kitten-penumbra');
  const meadow = {
    takeoffX: 327, restingY: 341, crestLift: 27, leapHeight: 76,
    firstContact: .36, leaveFirstStone: .395
  };
  // The sheet follows one painted tabby: sit → gather → leap → gather → looping gait.
  // Each pair of paintings has ten registered in-betweens including the first pose.
  const kittenSheet = { size: 200, columns: 11, gather: 20, landed: 60, walk: 70, walkFrames: 40 };
  const stones = [
    { x: 609, y: 390 }, { x: 688, y: 402, lift: 17 }, { x: 738, y: 419, lift: 11 },
    { x: 765, y: 447 }, { x: 814, y: 474 }, { x: 1016, y: 590 }
  ];
  // Tangents and distances belong to the painting, independent of breath length.
  const stoneTangents = stones.map((stone, i) => {
    const before = stones[Math.max(0, i - 1)];
    const after = stones[Math.min(stones.length - 1, i + 1)];
    const length = Math.hypot(after.x - before.x, after.y - before.y);
    return { x: (after.x - before.x) / length, y: (after.y - before.y) / length };
  });
  const trailLengths = stones.slice(1).map((to, i) => Math.hypot(to.x - stones[i].x, to.y - stones[i].y));
  // Allow for the gentle push from standstill and the easing of the last strides.
  const trailTimes = trailLengths.map((length, i) =>
    length * (i === 0 ? 1 / .92 : i === trailLengths.length - 1 ? 1.22 : 1));
  const trailDuration = trailTimes.reduce((sum, time) => sum + time, 0);

  function smoothStep(value) {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  }

  function hopLift(t, height) {
    // The paws meet the stone with zero vertical velocity.
    const arc = 4 * t * (1 - t);
    return height * arc * arc;
  }

  function kittenOnTrail(progress) {
    let time = progress * trailDuration;
    let segment = 0;
    let walked = 0;
    while (segment < trailTimes.length - 1 && time > trailTimes[segment]) {
      time -= trailTimes[segment];
      if (segment >= 2) walked += trailLengths[segment];
      segment++;
    }
    const from = stones[segment];
    const to = stones[segment + 1];
    const length = trailLengths[segment];
    const part = Math.min(1, time / trailTimes[segment]);
    let t = part;
    if (segment === 0) t = (part < .16 ? part * part / .32 : part - .08) / .92;
    if (segment === trailTimes.length - 1) t = part + .22 * part * (1 - part);

    // A cubic through the painted contacts keeps the heading continuous at each stone.
    const mix = smoothStep(t);
    const leave = length * t * (1 - t) ** 2;
    const enter = -length * t * t * (1 - t);
    const a = stoneTangents[segment], b = stoneTangents[segment + 1];
    const x = from.x + (to.x - from.x) * mix + leave * a.x + enter * b.x;
    const ground = from.y + (to.y - from.y) * mix + leave * a.y + enter * b.y;
    if (to.lift) {
      const pose = kittenSheet.gather + (kittenSheet.landed - kittenSheet.gather) * part;
      return { x, y: ground - hopLift(part, to.lift), ground, pose };
    }

    walked += t * length;
    // Blend out of the landing once. Carry the same paw cycle over every later stone.
    const stride = Math.max(0, walked - 22) / 57;
    const pose = walked < 22
      ? kittenSheet.landed + (kittenSheet.walk - kittenSheet.landed) * smoothStep(walked / 22)
      : kittenSheet.walk + (stride % 1) * kittenSheet.walkFrames;
    const bob = 1.6 * Math.sin(2 * Math.PI * stride) ** 2;
    return { x, y: ground - bob, ground, pose };
  }

  function drawKittenShadow(x, ground, clearance, perspective, opacity) {
    // Morning light comes from the right. Separation softens the cast and quickly
    // removes the small, dense shadow confined to the area directly under the paws.
    const softness = clearance / (clearance + 16);
    kittenShadow.setAttribute('transform', `translate(${x.toFixed(2)} ${ground.toFixed(2)}) scale(${perspective.toFixed(4)})`);
    kittenShadow.setAttribute('opacity', opacity.toFixed(3));
    kittenContact.setAttribute('opacity', ((1 - softness) ** 3).toFixed(3));
    kittenCast.setAttribute('transform', `translate(${(-.46 * clearance).toFixed(2)} ${(.16 * clearance).toFixed(2)})`);
    kittenCast.setAttribute('opacity', (.38 * (1 - softness)).toFixed(3));
    kittenPenumbra.setAttribute('stdDeviation', (1.6 + 5.4 * softness).toFixed(2));
  }

  function drawMeadow(inhale, part, fullness, duration, cycle) {
    const { takeoffX, restingY, crestLift, leapHeight, firstContact, leaveFirstStone } = meadow;
    const landing = stones[0];
    const motion = !reducedMotion.matches;
    const rise = motion ? fullness * crestLift : 0;
    let x = takeoffX;
    let y = restingY - rise;
    let ground = y;
    let pose = 0;
    let opacity = 1;
    let ripple = 0;
    if (motion && inhale) {
      pose = kittenSheet.gather * smoothStep((part - .48) / .52);
      if (cycle > 1) opacity = smoothStep(part / Math.min(.24, 720 / duration));
    } else if (motion) {
      if (part <= firstContact) {
        const jump = part / firstContact;
        const travel = smoothStep(jump);
        x += (landing.x - takeoffX) * travel;
        ground = restingY - crestLift + (landing.y - restingY + crestLift) * travel;
        y = ground - hopLift(jump, leapHeight);
        pose = kittenSheet.gather + (kittenSheet.landed - kittenSheet.gather) * jump;
      } else {
        const progress = Math.max(0, (part - leaveFirstStone) / (1 - leaveFirstStone));
        ({ x, y, ground, pose } = kittenOnTrail(progress));
        ripple = Math.min(1, (part - firstContact) * duration / Math.min(820, duration * .3));
      }
    }

    moundLift.setAttribute('scale', (2 * rise).toFixed(3));
    const perspective = 1 + Math.max(0, Math.min(.22, (ground - landing.y) * .0013));
    drawKittenShadow(x, ground, Math.max(0, ground - y), perspective, opacity);
    kittenPosition.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${perspective.toFixed(4)})`);
    kittenPosition.setAttribute('opacity', opacity.toFixed(3));
    const index = Math.floor(pose + 1e-7);
    const frame = index >= kittenSheet.walk + kittenSheet.walkFrames ? kittenSheet.walk : index;
    const frameX = String(-(frame % kittenSheet.columns) * kittenSheet.size);
    const frameY = String(-Math.floor(frame / kittenSheet.columns) * kittenSheet.size);
    if (kittenFrames.getAttribute('x') !== frameX) kittenFrames.setAttribute('x', frameX);
    if (kittenFrames.getAttribute('y') !== frameY) kittenFrames.setAttribute('y', frameY);

    const seedTravel = inhale ? fullness : 1 + .35 * part;
    const seedFade = inhale ? fullness : 1 - smoothStep(part / .48);
    meadowSeeds.setAttribute('transform', `translate(${(seedTravel * 17).toFixed(2)} ${(-seedTravel * 30).toFixed(2)})`);
    meadowSeeds.setAttribute('opacity', motion ? (seedFade * .50).toFixed(3) : '0');
    landingRipples.setAttribute('transform', `translate(${landing.x} ${landing.y + 16}) scale(${(.77 + ripple * 1.22).toFixed(3)})`);
    landingRipples.setAttribute('opacity', (.64 * Math.sin(Math.PI * ripple)).toFixed(3));
  }

  return ({ phase, part, fullness, cycle }) =>
    drawMeadow(phase.key === 'inhale', part, fullness, phase.duration, cycle);
})();
