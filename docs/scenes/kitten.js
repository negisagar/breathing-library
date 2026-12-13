'use strict';

// Source frames at 24 fps. Each action starts and ends with the same curled pose.
const kittenClips = [
  { name: 'yawn', start: 0, frames: 124 },
  { name: 'knead', start: 124, frames: 124 },
  { name: 'stretch', start: 248, frames: 124 },
  { name: 'turn', start: 372, frames: 192 }
];

const butterfly = { name: 'butterfly', start: 564, frames: 226 };

function regularVisit(elapsed, seed) {
  const slot = Math.floor(elapsed / 20000);
  const clip = kittenClips[slot % kittenClips.length];
  const start = slot * 20000 + 7500 + 2300 * Math.sin(seed * 2 * Math.PI + slot * 4.1);
  return { clip, start };
}

function canShowKitten(previewDuration) {
  return !previewDuration || previewDuration >= 6500;
}

function kittenAction(elapsed, seed, previewDuration = 0, butterflyAt = Infinity) {
  if (elapsed < 0) return null;
  // A short preview should never cut an action in half.
  if (!canShowKitten(previewDuration)) return null;
  let { clip, start } = previewDuration
    ? { clip: kittenClips[0], start: 900 }
    : regularVisit(elapsed, seed);
  if (!previewDuration && elapsed >= butterflyAt && start < butterflyAt + 20000) {
    // Let any gesture in progress finish. Skip visits that would otherwise
    // resume mid-gesture when the butterfly leaves.
    const prior = regularVisit(butterflyAt, seed);
    const arrival = prior.start < butterflyAt
      ? Math.max(butterflyAt, prior.start + prior.clip.frames * 1000 / 24 + 500)
      : butterflyAt;
    const departure = arrival + butterfly.frames * 1000 / 24;
    if (elapsed >= arrival && elapsed < departure) {
      clip = butterfly;
      start = arrival;
    } else if (start >= butterflyAt && start < departure + 500) {
      return null;
    }
  }
  const position = (elapsed - start) * 24 / 1000;
  const frame = Math.floor(position);
  if (frame < 0 || frame >= clip.frames) return null;
  // Ease through the shared sleeping pose. Use fractional frames so the
  // blend follows the breathing clock even between video frames or on pause.
  const edge = Math.min(1, position / 6, (clip.frames - position) / 10);
  const mix = edge * edge * (3 - 2 * edge);
  // The kitten sinks into the quilt as it stands or reaches up. Leave
  // enough space above its ears for the butterfly to clear the cue.
  const rises = clip.name === 'turn' || clip === butterfly;
  const depth = rises ? Math.sin(Math.PI * frame / clip.frames) ** 2 : 0;
  return { name: clip.name, frame: clip.start + frame, depth, mix };
}

// The MP4 contains a colour frame above its grayscale opacity mask. This keeps
// fine fur edges transparent even in browsers without native alpha video.
function createKittenPlayer(canvas) {
  const surface = canvas.closest('.sleeping-kitten');
  const ctx = canvas.getContext('2d');
  const scratch = document.createElement('canvas');
  const pixels = scratch.getContext('2d', { willReadFrequently: true });
  const { width, height } = canvas;
  scratch.width = width;
  scratch.height = height * 2;

  // A soft contact shadow below the low points of the silhouette follows
  // each paw, fading as it lifts. Make the brush once, outside the frame loop.
  const brush = document.createElement('canvas');
  brush.width = 72;
  brush.height = 24;
  const ink = brush.getContext('2d');
  ink.scale(1, 1 / 3);
  const shade = ink.createRadialGradient(36, 36, 0, 36, 36, 36);
  shade.addColorStop(0, '#29140989');
  shade.addColorStop(1, '#29140900');
  ink.fillStyle = shade;
  ink.fillRect(0, 0, 72, 72);

  function contact(bytes) {
    ctx.save();
    ctx.globalCompositeOperation = 'destination-over';
    const floor = height - 80;
    for (let x = 6; x < width; x += 12) {
      let y = height - 1;
      while (y > floor && bytes[(y * width + x) * 4 + 3] < 180) y--;
      if (y <= floor) continue;
      ctx.globalAlpha = Math.min(1, (y - floor) / 38);
      ctx.drawImage(brush, x - 36, y - 12);
    }
    ctx.restore();
  }

  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  let wanted, seeking, painted, mix, entry;
  let failed = false;

  function blend() {
    if (painted && mix !== wanted.mix) {
      surface.style.setProperty('--action-mix', wanted.mix.toFixed(4));
      mix = wanted.mix;
    }
  }

  function rest() {
    if (painted) delete surface.dataset.action;
    painted = null;
  }

  // One seek at a time. Skip missed frames on slower devices. The session
  // clock owns playback, so pause, preview and resume need no additional timer.
  function seek() {
    if (!wanted || seeking || failed || wanted.frame === painted?.frame || video.readyState < 1) return;
    seeking = wanted;
    video.currentTime = (seeking.frame + .5) / 24;
  }

  function paint(ready) {
    pixels.drawImage(video, 0, 0);
    const data = pixels.getImageData(0, 0, width, height * 2);
    const bytes = data.data;
    const length = width * height * 4;
    for (let i = 0; i < length; i += 4) {
      const alpha = bytes[i + length];
      bytes[i + 3] = alpha < 12 ? 0 : alpha > 244 ? 255 : alpha;
    }
    ctx.putImageData(data, 0, 0, 0, 0, width, height);
    contact(bytes);
    canvas.style.transform = ready.depth
      ? `translateY(${ready.depth * 5}%) scale(${1 - ready.depth * .055})`
      : '';
    painted = ready;
    blend();
    if (surface.dataset.action !== ready.name) surface.dataset.action = ready.name;
  }

  video.onseeked = () => {
    const ready = seeking;
    seeking = null;
    if (!ready || ready.name !== wanted?.name || failed) return seek();
    try {
      paint(ready);
    } catch {
      fallback();
    }
    seek();
  };

  function fallback() {
    failed = true;
    rest();
  }
  video.onerror = fallback;
  video.onloadedmetadata = seek;
  // One local blob avoids range requests for individual frames.
  async function load() {
    try {
      const response = await fetch(canvas.dataset.clips);
      if (!response.ok) throw new Error('Kitten animation unavailable');
      const url = URL.createObjectURL(await response.blob());
      video.onloadeddata = () => URL.revokeObjectURL(url);
      video.src = url;
      failed = false;
    } catch {
      fallback();
      if (!navigator.onLine) window.addEventListener('online', load, { once: true });
    }
  }
  load();

  return action => {
    if (!action || painted?.name !== action.name) rest();
    // If the download misses the opening pose, stay asleep until the next
    // action. Count from entry so a restored pause can still show any frame.
    if (entry?.name !== action?.name) entry = action;
    const missedStart = action && !painted && action.frame - entry.frame > 2;
    wanted = missedStart ? null : action;
    if (!wanted) return;
    blend();
    seek();
    return painted;
  };
}
