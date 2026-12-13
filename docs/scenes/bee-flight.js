'use strict';

// One circuit crosses the meadow, then visits the daisy on the way back.
// Phase durations and elapsed time are in milliseconds throughout.
const beeFlight = (() => {
  const route = [0, 2, 1];
  const clamp = t => Math.max(0, Math.min(1, t));
  function ease(value) {
    const t = clamp(value);
    return t * t * (3 - 2 * t);
  }

  // Time is relative to the crest. A longer hum extends the visit, not the descent.
  function path(time, inhale, descent) {
    const rising = time <= 0;
    const opening = Math.min(500, inhale * .3);
    const departure = time + inhale;
    const u = rising ? clamp((departure - opening * .45) / (inhale - opening * .45))
      : clamp(time / descent);
    const travel = rising ? .5 * ease(u ** 1.55) : .5 + .5 * ease(1 - (1 - u) ** 1.55);
    const lift = rising ? ease(1 - (1 - u) ** 1.55) : 1 - ease(u ** 1.5);
    return { travel, lift };
  }

  function pose(phase, part, cycle, still) {
    const rising = phase.key === 'inhale';
    const inhale = rising ? phase.duration : phase.start;
    const descent = rising ? 0 : Math.min(2000, phase.duration * .58);
    const time = rising ? (part - 1) * inhale : part * phase.duration;
    const index = (cycle - 1) % route.length;
    const from = route[index];
    const to = route[(index + 1) % route.length];
    const facing = Math.sign(to - from);
    const previous = Math.sign(from - route[(index + route.length - 1) % route.length]);
    const opening = Math.min(500, inhale * .3);
    const launch = (time + inhale) / opening;
    const landing = time - descent;
    const release = Math.min(500, phase.duration * .18);
    const turn = previous !== facing && cycle > 1 ? ease(launch) : 1;
    const wings = rising ? ease(launch) : 1 - ease((landing + 60) / 340);
    const hum = rising ? 0 : ease(landing / 240) * ease((phase.duration - time) / release);
    // A small damped bounce settles completely by the next takeoff.
    const rebound = .34 * Math.sin((landing - 175) / 76) * Math.exp(-Math.max(0, landing - 175) / 230);
    const load = rising ? 1 - ease((launch - .44) / .58)
      : ease(landing / 175) * (1 + rebound * ease((phase.duration - time) / release));
    const flight = path(time, inhale, descent);
    if (still) {
      return { from: 0, to: 2, facing: 1, turn: 1, wings: 0, hum: 0, load: 1, travel: 0, lift: 0 };
    }
    return { from, to, facing, turn, wings, hum, load, time, inhale, descent, ...flight };
  }

  return { pose, path };
})();
