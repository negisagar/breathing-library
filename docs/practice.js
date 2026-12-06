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
    defaults: { inhale: 3, exhale: 5, beeSound: false },
    phases: [['inhale', 'Inhale'], ['exhale', 'Hum as you exhale']]
  },
  'long-exhale': {
    title: 'Long Exhale',
    shape: 'tide',
    defaults: { inhale: 3, exhale: 5 },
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
    defaults: { inhale: 4, exhale: 4, selfPaced: true },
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
const saved = new Map();
const countdownMs = 3000;

let selected;
let session;
let frame;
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
    beeSound: !formControls.beeSound.disabled && formControls.beeSound.checked,
    selfPaced: !formControls.selfPaced.disabled && formControls.selfPaced.checked
  };
}

function createTimeline(practice, settings) {
  let cycleMs = 0;
  const phases = [];
  for (const [key, label, side] of practice.phases) {
    const duration = settings[key] * 1000;
    if (duration === 0) continue;
    phases.push({ key, label, side, start: cycleMs, duration });
    cycleMs += duration;
  }
  return { phases, cycleMs };
}

function updateSetupControls() {
  const shape = practices[selected].shape;
  const selfPaced = shape === 'belly' && formControls.selfPaced.checked;
  get('phase-timings').hidden = selfPaced;
  get('phase-timings').disabled = selfPaced;
  formControls.inhale.max = shape === 'tide' ? 29 : 30;
  const inhale = formControls.inhale.valueAsNumber;
  formControls.exhale.min = shape === 'tide'
    ? Math.min(30, Math.max(2, Math.floor(inhale || 1) + 1))
    : 1;
}

function openSetup(id) {
  selected = id;
  const practice = practices[id];
  const settings = saved.get(id) ?? practice.defaults;
  writeText(get('setup-title'), practice.title);
  const isBee = practice.shape === 'bee';
  const isBelly = practice.shape === 'belly';
  writeText(get('exhale-label'), isBee ? 'Exhale with hum' : 'Exhale');
  get('pace-option').hidden = !isBelly;
  formControls.selfPaced.disabled = !isBelly;
  formControls.selfPaced.checked = Boolean(settings.selfPaced);
  formControls.beeSound.disabled = !isBee || !beeFlight.soundSupported;
  formControls.beeSound.checked = Boolean(settings.beeSound);
  get('bee-sound-option').hidden = formControls.beeSound.disabled;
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
  (isBelly && settings.selfPaced ? formControls.selfPaced : formControls.inhale).focus();
}

function stopFrame() {
  if (frame !== undefined) cancelAnimationFrame(frame);
  frame = undefined;
}

function leaveSession() {
  stopFrame();
  if (session.practice.shape === 'bee') beeFlight.stopBuzz();
  session = undefined;
  resumeOnClose = false;
  sessionView.hidden = true;
  library.hidden = false;
}

function handleRoute() {
  const id = location.hash.slice(1);
  if (session?.id === id) return;
  if (session) leaveSession();
  if (Object.hasOwn(practices, id)) {
    openSetup(id);
  } else {
    if (dialog.open) dialog.close('navigation');
    if (id === 'practice-library') get(id).scrollIntoView();
  }
}

function drawShape(key, part, side) {
  const inhale = key === 'inhale';
  const eased = (1 - Math.cos(part * Math.PI)) / 2;
  const shape = session.practice.shape;
  if (shape === 'tide' || shape === 'belly') {
    const fullness = key === 'natural' ? .5 : inhale ? eased : 1 - eased;
    stage.style.setProperty('--breath-level', fullness.toFixed(4));
    return;
  }
  if (shape === 'nostril') {
    if (stage.dataset.nostrilSide !== (side ?? '')) stage.dataset.nostrilSide = side ?? '';
    if (stage.dataset.breathDirection !== key) stage.dataset.breathDirection = key;
    stage.style.setProperty('--air-travel', `${(inhale ? 1 - eased : eased) * 18}px`);
    return;
  }
  if (shape === 'circle') {
    const fullness = inhale ? eased : 1 - eased;
    stage.style.setProperty('--circle-scale', .64 + .68 * fullness);
    stage.style.setProperty('--motion-fade', .45 + .55 * fullness);
    return;
  }

  const exhale = key === 'exhale';
  const x = key === 'holdIn' ? part : key === 'holdOut' ? 1 - part : Number(exhale);
  const y = inhale ? 1 - part : exhale ? part : Number(key === 'holdOut');
  const fullness = inhale || exhale ? 1 - y : Number(key === 'holdIn');
  stage.style.setProperty('--dot-x', x * 100 + '%');
  stage.style.setProperty('--dot-y', y * 100 + '%');
  stage.style.setProperty('--box-fill', fullness * 100 + '%');
  stage.style.setProperty('--motion-fade', .38 + .62 * fullness);
}

function updateScreen() {
  const { elapsed, cycleMs, phases, settings, status } = session;
  const isBee = session.practice.shape === 'bee';
  let cue;

  if (elapsed < 0) {
    cue = 'Starting in ' + Math.ceil(-elapsed / 1000);
    if (isBee) {
      beeFlight.draw('inhale', 0, 1, elapsed, status);
    } else {
      drawShape(settings.selfPaced ? 'natural' : 'inhale', 0);
    }
  } else if (settings.selfPaced) {
    drawShape('natural', 0);
    cue = 'Self-paced';
  } else {
    const cycle = 1 + Math.floor(elapsed / cycleMs);
    const position = elapsed % cycleMs;
    const phase = phases.find(step => position < step.start + step.duration);
    const part = (position - phase.start) / phase.duration;
    if (isBee) {
      beeFlight.draw(phase.key, part, cycle, elapsed, status);
      if (phase.key === 'exhale' && status === 'running' && session.buzzedCycle !== cycle) {
        session.buzzedCycle = cycle;
        if (settings.beeSound) beeFlight.playBuzz();
      }
    } else {
      drawShape(phase.key, part, phase.side);
    }
    cue = phase.label;
  }

  if (status === 'paused') cue = 'Paused';
  if (status === 'finished') cue = 'Session ended';
  writeText(message, cue);
}

function tick(now) {
  session.elapsed = Math.max(session.elapsed, now - session.origin);
  frame = session.settings.selfPaced && session.elapsed >= 0 ? undefined : requestAnimationFrame(tick);
  updateScreen();
}

function play() {
  session.origin = performance.now() - session.elapsed;
  session.status = 'running';
  writeText(playPause, 'Pause');
  updateScreen();
  frame = requestAnimationFrame(tick);
}

function pause() {
  stopFrame();
  if (session.practice.shape === 'bee') beeFlight.stopBuzz();
  session.elapsed = Math.max(session.elapsed, performance.now() - session.origin);
  session.status = 'paused';
  writeText(playPause, 'Resume');
  updateScreen();
}

function finishSession() {
  stopFrame();
  if (session.practice.shape === 'bee') beeFlight.stopBuzz();
  session.status = 'finished';
  stopButton.hidden = true;
  writeText(playPause, 'Start again');
  updateScreen();
  playPause.focus();
}

function startSession(id, settings) {
  stopFrame();
  const practice = practices[id];
  if (practice.shape === 'bee') {
    beeFlight.stopBuzz();
    if (settings.beeSound) beeFlight.enableSound();
  }
  const timeline = settings.selfPaced ? {} : createTimeline(practice, settings);
  session = { id, practice, settings, ...timeline, elapsed: -countdownMs };
  stage.dataset.shape = practice.shape;
  stage.classList.toggle('amber', practice.shape === 'box');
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
  document.querySelector('.practice-card[href="#' + selected + '"]')?.focus({ preventScroll: true });
});

playPause.addEventListener('click', () => {
  if (session.status === 'running') pause();
  else if (session.status === 'paused') {
    if (session.settings.beeSound) beeFlight.enableSound();
    play();
  } else startSession(session.id, session.settings);
});

stopButton.addEventListener('click', finishSession);
get('session-settings').addEventListener('click', () => {
  resumeOnClose = session.status === 'running';
  if (resumeOnClose) pause();
  openSetup(session.id);
});

window.addEventListener('hashchange', handleRoute);
handleRoute();
