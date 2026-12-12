'use strict';

function createTimeline(practice, settings, origin = 0, firstCycle = 1) {
  let cycleMs = 0;
  const phases = [];
  for (const [key, label, side] of practice.phases) {
    const duration = settings[key] * 1000;
    if (!Number.isFinite(duration) || duration <= 0) throw new RangeError('Invalid phase duration');
    phases.push({ key, label, side, start: cycleMs, duration });
    cycleMs += duration;
  }
  return { phases, cycleMs, origin, firstCycle };
}

// Round both ends of the breath without adding a pause at either turn.
function breathFullness(key, part) {
  if (key === 'holdIn') return 1;
  if (key === 'holdOut') return 0;
  const eased = (1 - Math.cos(part * Math.PI)) / 2;
  return key === 'inhale' ? eased : 1 - eased;
}

function phaseAt(current, elapsed) {
  const timing = current.pendingTiming && elapsed >= current.pendingTiming.origin
    ? current.pendingTiming
    : current.timing;
  const completed = Math.floor((elapsed - timing.origin) / timing.cycleMs);
  const cycleStart = timing.origin + completed * timing.cycleMs;
  const position = elapsed - cycleStart;
  const phase = timing.phases.find(step => position < step.start + step.duration);
  const start = cycleStart + phase.start;
  return {
    phase, start, end: start + phase.duration,
    cycle: timing.firstCycle + completed,
    cycleEnd: cycleStart + timing.cycleMs
  };
}

function completionAt(current) {
  const target = current.finishAfter;
  if (!Number.isFinite(target)) return Infinity;
  const pending = current.pendingTiming;
  const timing = pending && target > pending.origin ? pending : current.timing;
  return timing.origin + Math.ceil((target - timing.origin) / timing.cycleMs) * timing.cycleMs;
}
