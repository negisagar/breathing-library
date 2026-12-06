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
const launchHill = get('belly-launch-hill');
const kitten = get('belly-kitten');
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
    selfPaced: !formControls.followKitten.disabled && !formControls.followKitten.checked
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
  const selfPaced = shape === 'belly' && !formControls.followKitten.checked;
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
  formControls.followKitten.disabled = !isBelly;
  formControls.followKitten.checked = isBelly && !settings.selfPaced;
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
  (isBelly && settings.selfPaced ? formControls.followKitten : formControls.inhale).focus();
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
      if (session.elapsed >= session.cycleMs) opacity = Math.min(1, part / .2);
    } else {
      const jumpSeconds = Math.min(session.settings.exhale * .72, 2.1);
      const jump = Math.min(1, part * session.settings.exhale / jumpSeconds);
      x = takeoffX + (landingX - takeoffX) * jump;
      y = peakY + (landingY - peakY) * jump - 45 * Math.sin(jump * Math.PI);
      if (jump < .5) pose = 8 + Math.floor(jump * 6);
      else if (jump < 1) pose = 11 + Math.floor((jump - .5) * 6);
      else pose = step;
      opacity = Math.min(1, (1 - part) / .17);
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
  if (!session.settings.selfPaced) drawKitten(inhale, part, fullness, crest);
}

function drawShape(key, part, side) {
  const inhale = key === 'inhale';
  const eased = (1 - Math.cos(part * Math.PI)) / 2;
  const shape = session.practice.shape;
  if (shape === 'tide') {
    stage.style.setProperty('--breath-level', (inhale ? eased : 1 - eased).toFixed(4));
    return;
  }
  if (shape === 'belly') {
    const fullness = key === 'natural' ? .5 : inhale ? eased : 1 - eased;
    drawMeadow(inhale, part, fullness);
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
  kitten.toggleAttribute('hidden', practice.shape !== 'belly' || settings.selfPaced);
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
