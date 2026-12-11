'use strict';

const practices = {
  circle: {
    title: 'Circle Breathing',
    shape: 'circle',
    defaults: { inhale: 5, exhale: 5 },
    soundLabel: 'Soft phase chimes',
    sounds: { inhale: 'chime-in', exhale: 'chime-out' },
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale']]
  },
  box: {
    title: 'Box Breathing',
    shape: 'box',
    defaults: { inhale: 4, holdIn: 4, exhale: 4, holdOut: 4 },
    soundLabel: 'Soft phase chimes',
    sounds: { inhale: 'chime-in', holdIn: 'chime-hold', exhale: 'chime-out', holdOut: 'chime-hold' },
    phases: [['inhale', 'Inhale'], ['holdIn', 'Hold'], ['exhale', 'Exhale'], ['holdOut', 'Hold']]
  },
  humming: {
    title: 'Humming Bee',
    shape: 'bee',
    defaults: { inhale: 3, exhale: 5 },
    soundLabel: 'Hum on exhale',
    sounds: { exhale: 'bee' },
    phases: [['inhale', 'Inhale'], ['exhale', 'Hum as you exhale']]
  },
  'long-exhale': {
    title: 'Long Exhale',
    shape: 'tide',
    defaults: { inhale: 3, exhale: 5 },
    soundLabel: 'Tide sound',
    sounds: { inhale: 'rise', exhale: 'fall' },
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale slowly']]
  },
  alternate: {
    title: 'Alternate Nostril',
    shape: 'nostril',
    defaults: { inhale: 4, exhale: 4 },
    soundLabel: 'Left and right chimes',
    sounds: { inhale: 'chime-in', exhale: 'chime-out' },
    phases: [
      ['inhale', 'Inhale left', 'left'],
      ['exhale', 'Exhale right', 'right'],
      ['inhale', 'Inhale right', 'right'],
      ['exhale', 'Exhale left', 'left']
    ]
  },
  belly: {
    title: 'Belly Breathing',
    shape: 'belly',
    defaults: { inhale: 4, exhale: 4 },
    soundLabel: 'Kitten meow on jump',
    sounds: { exhale: 'kitten' },
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale']]
  }
};

const get = id => document.getElementById(id);
const library = get('library');
const sessionView = get('session');
const stage = get('stage');
const message = get('stage-message');
const stopButton = get('stop-session');
const playPause = get('play-pause');
const dialog = get('setup');
const form = get('setup-form');
const formControls = form.elements;
const moreSettings = get('more-settings');
const shareLink = get('share-link');
const themeToggle = get('theme-toggle');
const speech = typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
const practiceAudio = new BreathingAudioEngine();
const audioLabPanel = get('audio-lab');
const audioLab = createAudioLab(audioLabPanel, practiceAudio);
const muteButton = get('mute-session');
const sessionVolume = get('session-volume');
const retryAudio = get('retry-audio');
const moundLift = get('mound-lift');
const meadowSeeds = get('belly-seeds');
const landingRipples = get('belly-ripples');
const kittenPosition = get('kitten-position');
const kittenFrames = get('kitten-frames');
const kittenShadow = get('kitten-shadow');
const kittenCast = get('kitten-cast');
const kittenContact = get('kitten-contact');
const kittenPenumbra = get('kitten-penumbra');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const saved = new Map();
const countdownMs = 3000;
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

let selected;
let session;
let frame;
let audioTimer;
let audioGeneration = 0;
let resumeOnClose = false;
let setupMuted = false;
let focusTimer;
let screenLock;
let wakePending = false;

function writeText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function readSettings() {
  return normalizedSettings(practices[selected], {
    inhale: formControls.inhale.valueAsNumber,
    holdIn: formControls.holdIn.disabled ? 0 : formControls.holdIn.valueAsNumber,
    exhale: formControls.exhale.valueAsNumber,
    holdOut: formControls.holdOut.disabled ? 0 : formControls.holdOut.valueAsNumber,
    sound: !formControls.sound.disabled && formControls.sound.checked,
    spoken: formControls.spoken.checked,
    minutes: Number(formControls.minutes.value),
    keepAwake: formControls.keepAwake.checked,
    focusMode: formControls.focusMode.checked,
    volume: formControls.volume.valueAsNumber / 100,
    muted: setupMuted
  });
}

function persistSettings(id, settings) {
  saved.set(id, settings);
  writePreference(id, settings);
}

function createTimeline(practice, settings, origin = 0, firstCycle = 1) {
  let cycleMs = 0;
  const phases = [];
  for (const [key, label, side] of practice.phases) {
    const duration = settings[key] * 1000;
    if (duration === 0) continue;
    phases.push({ key, label, side, start: cycleMs, duration });
    cycleMs += duration;
  }
  return { phases, cycleMs, origin, firstCycle };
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

function updateSetupControls() {
  const shape = practices[selected].shape;
  const max = timingBounds(shape, 'inhale')[1];
  formControls.inhale.max = max;
  const inhale = Math.min(max, Math.max(1, Math.floor(formControls.inhale.valueAsNumber || 1)));
  formControls.exhale.min = timingBounds(shape, 'exhale', inhale)[0];
  get('setup-volume').hidden = !formControls.sound.checked && !formControls.spoken.checked;
}

function fillSetup(practice, settings) {
  setupMuted = settings.muted;
  formControls.sound.disabled = !practice.soundLabel || !practiceAudio.supported;
  formControls.sound.checked = !formControls.sound.disabled && settings.sound;
  formControls.spoken.checked = Boolean(speech && settings.spoken);
  formControls.keepAwake.checked = settings.keepAwake;
  formControls.focusMode.checked = settings.focusMode;
  formControls.minutes.value = settings.minutes;
  formControls.volume.value = Math.round(settings.volume * 100);
  get('sound-option').hidden = formControls.sound.disabled;
  get('spoken-option').hidden = !speech;
  get('wake-option').hidden = !navigator.wakeLock;
  writeText(get('sound-label'), practice.soundLabel ?? '');
  for (const name of Object.keys(timingKeys)) formControls[name].value = settings[name] ?? 0;
  for (const label of form.querySelectorAll('[data-hold]')) {
    label.hidden = practice.shape !== 'box';
    label.querySelector('input').disabled = label.hidden;
  }
  updateSetupControls();
}

function openSetup(id, query = new URLSearchParams()) {
  selected = id;
  const practice = practices[id];
  const stored = normalizedSettings(practice, saved.get(id) ?? readPreference(id));
  const settings = linkedTimings(practice, stored, query);
  const card = document.querySelector(`.practice-card[href="#${id}"]`);
  const art = card.querySelector('.card-art').cloneNode(true);
  const setupArt = get('setup-art');
  setupArt.className = card.className.replace('practice-card', 'setup-art');
  setupArt.replaceChildren(art);
  writeText(get('setup-title'), practice.title);
  const isBee = practice.shape === 'bee';
  const isCircle = practice.shape === 'circle';
  writeText(get('submit-setup'), session && session.status !== 'finished' ? 'Apply settings' : 'Start session');
  writeText(get('inhale-label'), isCircle ? 'Inhalation (Circle Grows)' : 'Inhale');
  writeText(get('exhale-label'), isCircle ? 'Exhalation (Circle Shrinks)' : isBee ? 'Exhale with hum' : 'Exhale');
  fillSetup(practice, settings);
  moreSettings.open = false;
  shareLink.hidden = true;
  writeText(get('copy-status'), '');
  dialog.returnValue = '';
  if (!dialog.open) dialog.showModal();
  formControls.inhale.focus();
}

function stopFrame() {
  if (frame !== undefined) cancelAnimationFrame(frame);
  frame = undefined;
}

function elapsedAt(current, now = performance.now()) {
  const elapsed = current.audioOrigin === undefined
    ? now - current.origin
    : (practiceAudio.now - current.audioOrigin) * 1000;
  return Math.max(current.elapsed, elapsed);
}

function stopSessionAudio(immediate = false) {
  audioGeneration++;
  clearInterval(audioTimer);
  audioTimer = undefined;
  if (session?.settings.spoken) speech?.cancel();
  practiceAudio.stop(immediate);
  if (session) session.audioOrigin = undefined;
}

function scheduleAudio(current) {
  const elapsed = elapsedAt(current);
  const horizon = elapsed + 125;
  const finish = completionAt(current);
  // Move strictly forward from each phase end, including across a queued timing change.
  let cursor = Math.max(0, elapsed, current.audioCursor);
  while (cursor <= horizon && cursor < finish) {
    const { phase, start, end } = phaseAt(current, cursor);
    const sound = current.practice.sounds[phase.key];
    if (sound) {
      practiceAudio.playPhase({
        sound,
        duration: phase.duration / 1000,
        startAt: current.audioOrigin + cursor / 1000,
        offset: (cursor - start) / 1000,
        side: phase.side
      });
    }
    cursor = end;
    current.audioCursor = end;
  }
}

async function startSessionAudio(current) {
  if (!current.settings.sound || document.hidden) return;
  const generation = ++audioGeneration;
  retryAudio.hidden = true;
  try {
    await practiceAudio.unlock(Object.values(current.practice.sounds)[0]);
    if (generation !== audioGeneration || session !== current || current.status !== 'running' || document.hidden) return;
    const elapsed = elapsedAt(current);
    current.audioOrigin = practiceAudio.now - elapsed / 1000;
    current.audioCursor = elapsed;
    practiceAudio.setVolume(current.settings.volume);
    practiceAudio.setMuted(current.muted);
    scheduleAudio(current);
    audioTimer = setInterval(() => {
      if (generation === audioGeneration && practiceAudio.running) scheduleAudio(current);
    }, 25);
  } catch {
    if (generation !== audioGeneration || session !== current) return;
    current.origin = performance.now() - elapsedAt(current);
    stopSessionAudio(true);
    retryAudio.hidden = false;
  }
}

function syncAudioControls() {
  get('session-audio').hidden = !session.settings.sound && !session.settings.spoken;
  sessionVolume.value = Math.round(session.settings.volume * 100);
  muteButton.setAttribute('aria-pressed', session.muted);
  retryAudio.hidden = true;
}

function speakPhase(current, phase, start) {
  if (!speech || !current.settings.spoken || current.status !== 'running' || current.spokenAt === start) return;
  current.spokenAt = start;
  if (current.muted || current.elapsed - start > 180 || document.hidden) return;
  const label = phase.label === 'Hum as you exhale' ? 'Hum' : phase.label === 'Exhale slowly' ? 'Exhale' : phase.label;
  const utterance = new SpeechSynthesisUtterance(label);
  const localVoice = speech.getVoices().find(voice => voice.localService && voice.lang.startsWith('en'));
  utterance.lang = localVoice?.lang ?? 'en';
  if (localVoice) utterance.voice = localVoice;
  utterance.rate = 1.08;
  utterance.volume = current.settings.volume;
  speech.cancel();
  speech.speak(utterance);
}

function wantsWakeLock() {
  return session?.status === 'running' && session.settings.keepAwake && !document.hidden;
}

async function syncWakeLock() {
  if (!navigator.wakeLock) return;
  if (!wantsWakeLock()) {
    const lock = screenLock;
    screenLock = undefined;
    if (lock) await lock.release().catch(() => {});
    return;
  }
  if (screenLock || wakePending) return;
  wakePending = true;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (!wantsWakeLock()) {
      await lock.release();
      return;
    }
    screenLock = lock;
    lock.addEventListener('release', () => {
      if (screenLock === lock) screenLock = undefined;
    }, { once: true });
  } catch {
    // A browser can decline screen locks while the device is conserving power.
  } finally {
    wakePending = false;
  }
}

function showControls() {
  clearTimeout(focusTimer);
  sessionView.classList.remove('controls-dimmed');
  if (session?.status === 'running' && session.settings.focusMode && !dialog.open) {
    focusTimer = setTimeout(() => sessionView.classList.add('controls-dimmed'), 3000);
  }
}

function applyTheme(dusk) {
  document.documentElement.dataset.theme = dusk ? 'dusk' : 'dawn';
  get('theme-color').content = dusk ? '#111a24' : '#101c18';
  get('hero-mobile').srcset = dusk ? './assets/manali-dusk-mobile.webp' : './assets/manali-dawn-mobile.webp';
  get('hero-image').src = dusk ? './assets/manali-dusk.webp' : './assets/manali-dawn.webp';
  themeToggle.setAttribute('aria-pressed', dusk);
}

function leaveSession() {
  stopFrame();
  stopSessionAudio();
  session = undefined;
  resumeOnClose = false;
  showControls();
  syncWakeLock();
  sessionView.hidden = true;
  library.hidden = false;
}

function handleRoute() {
  const { id, query } = practiceRoute(location.hash);
  if (session?.id === id && !query.size) return;
  if (session) leaveSession();
  if (!audioLabPanel.hidden && id !== 'audio-lab') audioLab.stop();
  audioLabPanel.hidden = id !== 'audio-lab';
  library.hidden = !audioLabPanel.hidden;
  if (Object.hasOwn(practices, id)) {
    openSetup(id, query);
  } else {
    if (dialog.open) dialog.close('navigation');
    if (id === 'practice-library') get(id).scrollIntoView();
  }
}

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

function drawShape({ key, side, duration }, part, fullness, cycle = 1) {
  const inhale = key === 'inhale';
  const shape = session.practice.shape;
  if (shape === 'tide') {
    stage.style.setProperty('--breath-level', fullness.toFixed(4));
    return;
  }
  if (shape === 'belly') {
    drawMeadow(inhale, part, fullness, duration, cycle);
    return;
  }
  if (shape === 'nostril') {
    if (stage.dataset.nostrilSide !== (side ?? '')) stage.dataset.nostrilSide = side ?? '';
    stage.style.setProperty('--nostril-fullness', fullness.toFixed(4));
    return;
  }
  if (shape === 'circle') {
    stage.style.setProperty('--circle-scale', .64 + .68 * fullness);
    stage.style.setProperty('--motion-fade', .45 + .55 * fullness);
    return;
  }

  const exhale = key === 'exhale';
  const x = key === 'holdIn' ? part : key === 'holdOut' ? 1 - part : Number(exhale);
  const y = inhale ? 1 - part : exhale ? part : Number(key === 'holdOut');
  const fill = inhale || exhale ? 1 - y : Number(key === 'holdIn');
  stage.style.setProperty('--dot-x', x * 100 + '%');
  stage.style.setProperty('--dot-y', y * 100 + '%');
  stage.style.setProperty('--box-fill', fill * 100 + '%');
  stage.style.setProperty('--motion-fade', .38 + .62 * fill);
}

function updateScreen() {
  const { elapsed, status } = session;
  const shape = session.practice.shape;
  let cue;
  let phaseKey;

  if (elapsed < 0) {
    cue = 'Starting in ' + Math.ceil(-elapsed / 1000);
    phaseKey = 'countdown';
    if (shape === 'bee') {
      beeFlight.draw('inhale', 0, 1, elapsed, status);
    } else {
      drawShape(session.timing.phases[0], 0, 0);
    }
  } else {
    if (session.pendingTiming && elapsed >= session.pendingTiming.origin) {
      session.timing = session.pendingTiming;
      session.pendingTiming = undefined;
    }
    const { phase, start, cycle } = phaseAt(session, elapsed);
    const part = Math.max(0, Math.min(1, (elapsed - start) / phase.duration));
    const eased = (1 - Math.cos(part * Math.PI)) / 2;
    const fullness = { inhale: eased, holdIn: 1, exhale: 1 - eased, holdOut: 0 }[phase.key];
    phaseKey = phase.key;
    speakPhase(session, phase, start);
    if (shape === 'bee') {
      beeFlight.draw(phase.key, part, cycle, elapsed, status);
    } else {
      drawShape(phase, part, fullness, cycle);
    }
    if (shape !== 'belly') {
      const fadeFraction = Math.min(.35, 700 / phase.duration);
      const fade = Math.min(1, part / fadeFraction, (1 - part) / fadeFraction);
      stage.style.setProperty('--cue-opacity', (fade * fade * (3 - 2 * fade)).toFixed(3));
      stage.style.setProperty('--cue-scale', (.91 + .18 * fullness).toFixed(3));
    }
    cue = phase.label;
  }

  if (status === 'paused') cue = 'Paused';
  if (status === 'finished') cue = session.completed ? 'Practice complete' : 'Session ended';
  if (stage.dataset.status !== status) stage.dataset.status = status;
  if (stage.dataset.phase !== phaseKey) stage.dataset.phase = phaseKey;
  writeText(message, cue);
}

function tick(now) {
  session.elapsed = elapsedAt(session, now);
  const end = completionAt(session);
  if (session.elapsed >= end) {
    finishSession(end);
    return;
  }
  frame = requestAnimationFrame(tick);
  updateScreen();
}

function play() {
  session.origin = performance.now() - session.elapsed;
  session.status = 'running';
  writeText(playPause, 'Pause');
  showControls();
  syncWakeLock();
  updateScreen();
  frame = requestAnimationFrame(tick);
  startSessionAudio(session);
}

function pause(immediate = false) {
  stopFrame();
  session.elapsed = elapsedAt(session);
  stopSessionAudio(immediate);
  session.status = 'paused';
  showControls();
  syncWakeLock();
  writeText(playPause, 'Resume');
  updateScreen();
}

function finishSession(end = Infinity) {
  stopFrame();
  session.completed = Number.isFinite(end);
  if (session.completed) session.elapsed = end - .01;
  else if (session.status === 'running') session.elapsed = elapsedAt(session);
  stopSessionAudio();
  session.status = 'finished';
  showControls();
  syncWakeLock();
  stopButton.hidden = true;
  writeText(playPause, 'Start again');
  updateScreen();
  playPause.focus();
}

function startSession(id, settings) {
  stopFrame();
  stopSessionAudio();
  const practice = practices[id];
  const timing = createTimeline(practice, settings);
  session = { id, practice, settings, timing, muted: settings.muted, elapsed: -countdownMs,
    finishAfter: settings.minutes ? settings.minutes * 60000 : Infinity };
  stage.dataset.shape = practice.shape;
  syncAudioControls();
  writeText(get('session-title'), practice.title);
  stopButton.hidden = false;
  library.hidden = true;
  sessionView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  play();
  playPause.focus();
}

form.addEventListener('input', updateSetupControls);

form.addEventListener('submit', event => {
  event.preventDefault();
  const settings = readSettings();
  persistSettings(selected, settings);
  if (session?.id === selected && session.status !== 'finished') {
    const resume = resumeOnClose;
    resumeOnClose = false;
    const currentCycle = phaseAt(session, Math.max(0, session.elapsed));
    session.pendingTiming = session.elapsed < 0
      ? createTimeline(session.practice, settings)
      : createTimeline(session.practice, settings, currentCycle.cycleEnd, currentCycle.cycle + 1);
    session.settings = settings;
    session.muted = settings.muted;
    session.finishAfter = settings.minutes ? Math.max(settings.minutes * 60000, session.elapsed) : Infinity;
    syncAudioControls();
    dialog.close('apply');
    if (resume) play();
    return;
  }
  dialog.close('start');
  startSession(selected, settings);
});

get('cancel-setup').addEventListener('click', () => dialog.close());
get('reset-settings').addEventListener('click', () => {
  const practice = practices[selected];
  fillSetup(practice, normalizedSettings(practice));
  shareLink.hidden = true;
  formControls.inhale.focus();
});

get('copy-timing').addEventListener('click', async () => {
  if (!form.reportValidity()) return;
  const id = selected;
  const url = new URL(location.href);
  url.hash = shareHash(id, practices[id], readSettings());
  try {
    await navigator.clipboard.writeText(url.href);
    writeText(get('copy-status'), 'Timing link copied.');
    shareLink.hidden = true;
  } catch {
    shareLink.value = url.href;
    shareLink.hidden = false;
    shareLink.focus();
    shareLink.select();
    writeText(get('copy-status'), 'Select and copy this timing link.');
  }
});

dialog.addEventListener('close', () => {
  if (dialog.open || dialog.returnValue === 'navigation') return;
  if (session) {
    if (resumeOnClose && session.status === 'paused') play();
    resumeOnClose = false;
    return;
  }
  if (practiceRoute(location.hash).id !== selected) return;
  history.replaceState(null, '', '#practice-library');
  handleRoute();
  document.querySelector('.practice-card[href="#' + selected + '"]')?.focus({ preventScroll: true });
});

playPause.addEventListener('click', () => {
  if (session.status === 'running') pause();
  else if (session.status === 'paused') play();
  else startSession(session.id, session.settings);
});

function toggleMute() {
  session.muted = !session.muted;
  session.settings.muted = session.muted;
  muteButton.setAttribute('aria-pressed', session.muted);
  if (session.muted && session.settings.spoken) speech?.cancel();
  practiceAudio.setMuted(session.muted);
  persistSettings(session.id, session.settings);
}

muteButton.addEventListener('click', toggleMute);

sessionVolume.addEventListener('input', () => {
  session.settings.volume = sessionVolume.valueAsNumber / 100;
  practiceAudio.setVolume(session.settings.volume);
  if (session.settings.volume === 0 && session.settings.spoken) speech?.cancel();
  persistSettings(session.id, session.settings);
});

retryAudio.addEventListener('click', () => {
  if (session.status === 'running') startSessionAudio(session);
  else if (session.status === 'paused') play();
});

stopButton.addEventListener('click', () => finishSession());
get('session-settings').addEventListener('click', () => {
  resumeOnClose = session.status === 'running';
  if (resumeOnClose) pause();
  openSetup(session.id);
});

practiceAudio.onInterrupted = () => {
  if (!audioLabPanel.hidden) audioLab.stop(true);
  if (session?.audioOrigin !== undefined && session.status === 'running') pause(true);
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (!audioLabPanel.hidden) audioLab.stop(true);
    if (session?.status === 'running' && (session.settings.sound || session.settings.spoken)) pause(true);
  }
  syncWakeLock();
});

for (const event of ['pointermove', 'pointerdown', 'focusin']) {
  document.addEventListener(event, () => { if (session?.settings.focusMode) showControls(); }, { passive: true });
}

document.addEventListener('keydown', event => {
  if (!session || dialog.open || event.defaultPrevented || event.metaKey || event.altKey || event.ctrlKey) return;
  showControls();
  if (event.repeat) return;
  if (event.key === 'Escape') {
    location.hash = 'practice-library';
    return;
  }
  if (event.target.closest?.('input, select, textarea, [contenteditable]')) return;
  if (event.key.toLowerCase() === 'm' && !get('session-audio').hidden) toggleMute();
  if (event.code === 'Space' && !event.target.closest?.('button, a, summary')) {
    event.preventDefault();
    playPause.click();
  }
});

applyTheme(readPreference('theme') === 'dusk');
themeToggle.addEventListener('click', () => {
  const dusk = themeToggle.getAttribute('aria-pressed') !== 'true';
  applyTheme(dusk);
  writePreference('theme', dusk ? 'dusk' : 'dawn');
});

window.addEventListener('hashchange', handleRoute);
handleRoute();

if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
