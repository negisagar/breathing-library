'use strict';

// Pick one drowsy gesture per ten-second window. Reading by session time
// keeps it stable on pause, tab changes, and returns from the setup preview.
function kittenGesture(ms, seed) {
  const slot = Math.floor(ms / 10000);
  const start = 5200 + 2300 * Math.sin(seed * 2 * Math.PI + slot * 2.4);
  const t = ms % 10000 - start;
  const pose = { near: 0, far: 0, paw: 0 };
  if (t <= 0 || t >= 1900) return pose;

  function pulse(delay, duration) {
    const part = (t - delay) / duration;
    return part > 0 && part < 1 ? Math.sin(Math.PI * part) ** 2 : 0;
  }

  switch (slot % 4) {
    case 0:
      pose.far = 12 * pulse(0, 470) + 5 * pulse(520, 340);
      break;
    case 1:
      pose.paw = 9 * pulse(0, 1600);
      break;
    case 2:
      pose.near = -10 * pulse(0, 570);
      pose.far = 5 * pulse(300, 510);
      break;
    case 3:
      pose.near = -9 * pulse(0, 450);
      pose.paw = 6 * pulse(440, 1450);
  }
  return pose;
}

const drawBelly = (() => {
  const crest = document.querySelector('.quilt-crest');
  const fold = document.querySelector('.quilt-fold');
  const canvas = document.querySelector('.sleeping-kitten canvas');
  const daylight = document.querySelector('.cottage-window');
  const flank = document.getElementById('kitten-flank');
  const near = document.getElementById('kitten-near');
  const far = document.getElementById('kitten-far');
  const paw = document.getElementById('kitten-paw');
  let seed = Math.random();
  let last = {};
  let player;

  return ({ elapsed, fullness, previewDuration, butterflyAt }) => {
    if (elapsed < 0 && last.elapsed >= 0) seed = Math.random();
    const still = reducedMotion.matches;
    const level = still ? 0 : fullness;
    if (!still && canShowKitten(previewDuration)) player ??= createKittenPlayer(canvas);
    const action = player?.(still ? null : kittenAction(elapsed, seed, previewDuration, butterflyAt));
    if (level !== last.level) {
      // The rib cage opens behind the tucked tail. The chin and paws stay put.
      flank.setAttribute('transform', `rotate(${(2.6 * level).toFixed(3)} 890 515)`);
      crest.style.translate = '0 ' + (-13 * level).toFixed(4) + '%';
      fold.style.translate = '-50% ' + (-3 * level).toFixed(4) + '%';
      daylight.style.setProperty('--sunlight', (.12 + .64 * level).toFixed(3));
    }

    const pose = kittenGesture(still ? 0 : Math.max(0, elapsed), seed);
    if (pose.near !== last.near) near.setAttribute('transform', `rotate(${pose.near} 1052 255)`);
    if (pose.far !== last.far) far.setAttribute('transform', `rotate(${pose.far} 1522 344)`);
    if (pose.paw !== last.paw) paw.setAttribute('transform', `rotate(${pose.paw} 1370 718)`);
    last = { ...pose, level, elapsed };
    return action;
  };
})();
