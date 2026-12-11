'use strict';

const practices = {
  circle: {
    title: 'Circle Breathing',
    shape: 'circle',
    defaults: { inhale: 5, exhale: 5 },
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale']]
  },
  box: {
    title: 'Box Breathing',
    shape: 'box',
    defaults: { inhale: 4, holdIn: 4, exhale: 4, holdOut: 4 },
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
const practiceAudio = new BreathingAudioEngine();
const audioLabPanel = get('audio-lab');
const audioLab = createAudioLab(audioLabPanel, practiceAudio);
const muteButton = get('mute-session');
const sessionVolume = get('session-volume');
const retryAudio = get('retry-audio');
const launchHill = get('belly-launch-hill');
const kittenPosition = get('kitten-position');
const kittenFrames = get('kitten-frames');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const saved = new Map();
const countdownMs = 3000;
const meadow = {
  hillStart: 28,
  hillFoot: 169,
  hillTop: 126,
  takeoffX: 142,
  restingY: 149,
  peakY: 107,
  landingX: 300,
  landingY: 145
};

let selected;
let session;
let frame;
let audioTimer;
let audioGeneration = 0;
let resumeOnClose = false;

function writeText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function readSettings() {
  return {
    inhale: formControls.inhale.valueAsNumber,
    holdIn: formControls.holdIn.disabled ? 0 : formControls.holdIn.valueAsNumber,
    exhale: formControls.exhale.valueAsNumber,
    holdOut: formControls.holdOut.disabled ? 0 : formControls.holdOut.valueAsNumber,
    sound: !formControls.sound.disabled && formControls.sound.checked,
    volume: formControls.volume.valueAsNumber / 100,
    muted: Boolean(saved.get(selected)?.muted)
  };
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

function updateSetupControls() {
  const shape = practices[selected].shape;
  formControls.inhale.max = shape === 'tide' ? 29 : 30;
  const inhale = formControls.inhale.valueAsNumber;
  formControls.exhale.min = shape === 'tide'
    ? Math.min(30, Math.max(2, Math.floor(inhale || 1) + 1))
    : 1;
  get('setup-volume').hidden = formControls.sound.disabled || !formControls.sound.checked;
}

function openSetup(id) {
  selected = id;
  const practice = practices[id];
  const settings = saved.get(id) ?? practice.defaults;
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
  formControls.sound.disabled = !practice.soundLabel || !practiceAudio.supported;
  formControls.sound.checked = Boolean(settings.sound);
  formControls.volume.value = Math.round((settings.volume ?? .2) * 100);
  get('sound-option').hidden = formControls.sound.disabled;
  writeText(get('sound-label'), practice.soundLabel ?? '');
  for (const name of ['inhale', 'holdIn', 'exhale', 'holdOut']) {
    formControls[name].value = settings[name] ?? 0;
  }
  for (const label of form.querySelectorAll('[data-hold]')) {
    label.hidden = practice.shape !== 'box';
    label.querySelector('input').disabled = label.hidden;
  }
  updateSetupControls();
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
  practiceAudio.stop(immediate);
  if (session) session.audioOrigin = undefined;
}

function scheduleAudio(current) {
  const elapsed = elapsedAt(current);
  const horizon = elapsed + 125;
  // Move strictly forward from each phase end, including across a queued timing change.
  let cursor = Math.max(0, elapsed, current.audioCursor);
  while (cursor <= horizon) {
    const { phase, start, end } = phaseAt(current, cursor);
    const sound = current.practice.sounds[phase.key];
    if (sound) {
      practiceAudio.playPhase({
        sound,
        duration: phase.duration / 1000,
        startAt: current.audioOrigin + cursor / 1000,
        offset: (cursor - start) / 1000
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
  get('session-audio').hidden = !session.settings.sound;
  sessionVolume.value = Math.round(session.settings.volume * 100);
  muteButton.setAttribute('aria-pressed', session.muted);
  retryAudio.hidden = true;
}

function leaveSession() {
  stopFrame();
  stopSessionAudio();
  session = undefined;
  resumeOnClose = false;
  sessionView.hidden = true;
  library.hidden = false;
}

function handleRoute() {
  const id = location.hash.slice(1);
  if (session?.id === id) return;
  if (session) leaveSession();
  if (!audioLabPanel.hidden && id !== 'audio-lab') audioLab.stop();
  audioLabPanel.hidden = id !== 'audio-lab';
  library.hidden = !audioLabPanel.hidden;
  if (Object.hasOwn(practices, id)) {
    openSetup(id);
  } else {
    if (dialog.open) dialog.close('navigation');
    if (id === 'practice-library') get(id).scrollIntoView();
  }
}

function drawKitten(inhale, part, fullness, crest) {
  const { hillStart, hillFoot, hillTop, takeoffX, peakY, landingX, landingY } = meadow;
  let x = takeoffX;
  let y = crest;
  let opacity = 1;
  let pose = 0;

  if (!reducedMotion.matches) {
    const step = Math.floor(Math.max(0, session.elapsed) / 190) % 4;
    if (inhale) {
      const entryX = 42;
      x = entryX + (takeoffX - entryX) * fullness;
      const slope = Math.min(1, (x - hillStart) / (hillTop - hillStart));
      const height = slope * slope * (3 - 2 * slope);
      y = hillFoot + (crest - hillFoot) * height;
      if (part > .06 && part < .86) pose = 4 + step;
      else pose = step;
      if (session.timing.firstCycle > 1 || session.elapsed >= session.timing.cycleMs) {
        opacity = Math.min(1, part / .2);
      }
    } else {
      const jump = Math.min(1, part / .8);
      x = takeoffX + (landingX - takeoffX) * jump;
      y = peakY + (landingY - peakY) * jump - 45 * Math.sin(jump * Math.PI);
      if (jump < .5) pose = 8 + Math.floor(jump * 6);
      else if (jump < 1) pose = 11 + Math.floor((jump - .5) * 6);
      else pose = step;
      opacity = Math.min(1, (1 - part) / .09);
    }
  }

  kittenPosition.setAttribute('transform', `translate(${x.toFixed(2)} ${y.toFixed(2)})`);
  kittenPosition.setAttribute('opacity', opacity.toFixed(2));
  const frameOffset = String(-pose * 96);
  if (kittenFrames.getAttribute('x') !== frameOffset) kittenFrames.setAttribute('x', frameOffset);
}

function drawMeadow(inhale, part, fullness) {
  const { hillStart, hillFoot, hillTop, takeoffX, restingY, peakY } = meadow;
  const level = reducedMotion.matches ? .5 : fullness;
  const crest = Number((restingY + (peakY - restingY) * level).toFixed(2));
  const third = (hillTop - hillStart) / 3;
  const path = `M12 176Q19 ${hillFoot} ${hillStart} ${hillFoot}
    C${hillStart + third} ${hillFoot} ${hillTop - third} ${crest} ${hillTop} ${crest}H${takeoffX}
    C164 ${crest} 172 173 192 177Q199 181 193 189Q184 203 158 204H42Q17 202 11 186Q9 181 12 176Z`;
  if (launchHill.getAttribute('d') !== path) launchHill.setAttribute('d', path);
  drawKitten(inhale, part, fullness, crest);
}

function drawShape(key, part, fullness, side) {
  const inhale = key === 'inhale';
  const shape = session.practice.shape;
  if (shape === 'tide') {
    stage.style.setProperty('--breath-level', fullness.toFixed(4));
    return;
  }
  if (shape === 'belly') {
    drawMeadow(inhale, part, fullness);
    return;
  }
  if (shape === 'nostril') {
    if (stage.dataset.nostrilSide !== (side ?? '')) stage.dataset.nostrilSide = side ?? '';
    if (stage.dataset.breathDirection !== key) stage.dataset.breathDirection = key;
    stage.style.setProperty('--air-travel', `${(1 - fullness) * 18}px`);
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
      drawShape('inhale', 0, 0, session.timing.phases[0].side);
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
    if (shape === 'bee') {
      beeFlight.draw(phase.key, part, cycle, elapsed, status);
    } else {
      drawShape(phase.key, part, fullness, phase.side);
    }
    if (shape === 'belly') {
      stage.style.setProperty('--phase-progress', part.toFixed(3));
    } else {
      const fadeFraction = Math.min(.35, 700 / phase.duration);
      const fade = Math.min(1, part / fadeFraction, (1 - part) / fadeFraction);
      stage.style.setProperty('--cue-opacity', (fade * fade * (3 - 2 * fade)).toFixed(3));
      stage.style.setProperty('--cue-scale', (.91 + .18 * fullness).toFixed(3));
    }
    cue = phase.label;
  }

  if (status === 'paused') cue = 'Paused';
  if (status === 'finished') cue = 'Session ended';
  if (stage.dataset.status !== status) stage.dataset.status = status;
  if (stage.dataset.phase !== phaseKey) stage.dataset.phase = phaseKey;
  writeText(message, cue);
}

function tick(now) {
  session.elapsed = elapsedAt(session, now);
  frame = requestAnimationFrame(tick);
  updateScreen();
}

function play() {
  session.origin = performance.now() - session.elapsed;
  session.status = 'running';
  writeText(playPause, 'Pause');
  updateScreen();
  frame = requestAnimationFrame(tick);
  startSessionAudio(session);
}

function pause(immediate = false) {
  stopFrame();
  session.elapsed = elapsedAt(session);
  stopSessionAudio(immediate);
  session.status = 'paused';
  writeText(playPause, 'Resume');
  updateScreen();
}

function finishSession() {
  stopFrame();
  if (session.status === 'running') session.elapsed = elapsedAt(session);
  stopSessionAudio();
  session.status = 'finished';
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
  session = { id, practice, settings, timing, muted: settings.muted, elapsed: -countdownMs };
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
  saved.set(selected, settings);
  if (session?.id === selected && session.status !== 'finished') {
    const resume = resumeOnClose;
    resumeOnClose = false;
    const currentCycle = phaseAt(session, Math.max(0, session.elapsed));
    session.pendingTiming = session.elapsed < 0
      ? createTimeline(session.practice, settings)
      : createTimeline(session.practice, settings, currentCycle.cycleEnd, currentCycle.cycle + 1);
    session.settings = settings;
    session.muted = settings.muted;
    syncAudioControls();
    dialog.close('apply');
    if (resume) play();
    return;
  }
  dialog.close('start');
  startSession(selected, settings);
});

get('cancel-setup').addEventListener('click', () => dialog.close());

dialog.addEventListener('close', () => {
  if (dialog.returnValue === 'navigation') return;
  if (session) {
    if (resumeOnClose && session.status === 'paused') play();
    resumeOnClose = false;
    return;
  }
  history.replaceState(null, '', '#practice-library');
  handleRoute();
  document.querySelector('.practice-card[href="#' + selected + '"]')?.focus({ preventScroll: true });
});

playPause.addEventListener('click', () => {
  if (session.status === 'running') pause();
  else if (session.status === 'paused') play();
  else startSession(session.id, session.settings);
});

muteButton.addEventListener('click', () => {
  session.muted = !session.muted;
  session.settings.muted = session.muted;
  muteButton.setAttribute('aria-pressed', session.muted);
  practiceAudio.setMuted(session.muted);
});

sessionVolume.addEventListener('input', () => {
  session.settings.volume = sessionVolume.valueAsNumber / 100;
  practiceAudio.setVolume(session.settings.volume);
});

retryAudio.addEventListener('click', () => {
  if (session.status === 'running') startSessionAudio(session);
  else if (session.status === 'paused') play();
});

stopButton.addEventListener('click', finishSession);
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
  if (!document.hidden) return;
  if (!audioLabPanel.hidden) audioLab.stop(true);
  if (session?.settings.sound && session.status === 'running') pause(true);
});

window.addEventListener('hashchange', handleRoute);
if (!location.hash) history.replaceState(null, '', '#belly');
handleRoute();
