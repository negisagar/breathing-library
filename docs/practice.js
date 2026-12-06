'use strict';

const practices = {
  circle: {
    title: 'Circle Breathing',
    description: 'Breathe in as the circle grows and out as it shrinks.',
    shape: 'circle',
    defaults: { inhale: 5, exhale: 5, rounds: 6, showCues: false },
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale']]
  },
  box: {
    title: 'Box Breathing',
    description: 'Follow the point around the box. Set either hold to 0 to skip it.',
    shape: 'box',
    defaults: { inhale: 4, holdIn: 4, exhale: 4, holdOut: 4, rounds: 4, showCues: true },
    phases: [['inhale', 'Inhale'], ['holdIn', 'Hold'], ['exhale', 'Exhale'], ['holdOut', 'Hold']]
  },
  humming: {
    title: 'Humming Bee',
    description: 'Sit comfortably. Inhale gently through your nose as the bee rises, then hum softly as you breathe out down the wave.',
    sessionHint: 'Bhramari · Breathe in as the bee rises. Hum as it glides down.',
    shape: 'bee',
    defaults: { inhale: 3, exhale: 5, rounds: 5, showCues: true, beeSound: false },
    phases: [['inhale', 'Breathe in gently'], ['exhale', 'Hum as you breathe out']]
  },
  'long-exhale': {
    title: 'Long Exhale',
    description: 'Breathe in gently as the tide rises. Let it recede on a longer, easy exhale.',
    note: 'Choose a longer exhale that still feels comfortable.',
    source: 'https://www.asph.nhs.uk/relaxation-breathing-and-mindful-movement',
    shape: 'tide',
    defaults: { inhale: 3, exhale: 5, rounds: 6, showCues: true },
    phases: [['inhale', 'Breathe in gently'], ['exhale', 'Breathe out slowly']]
  },
  alternate: {
    title: 'Alternate Nostril',
    description: 'Sit comfortably. Use your right thumb to gently close your right nostril and your right ring finger to close your left nostril. The highlighted side is the one you breathe through.',
    note: 'Breathe in left, out right, in right, then out left. Switch sides gently between cues.',
    source: 'https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=56',
    sessionHint: 'Nadi Shodhana · Follow the highlighted side and the inhale or exhale cue.',
    shape: 'nostril',
    defaults: { inhale: 4, exhale: 4, rounds: 5, showCues: true },
    phases: [
      ['inhale', 'Inhale through your left nostril', 'left'],
      ['exhale', 'Exhale through your right nostril', 'right'],
      ['inhale', 'Inhale through your right nostril', 'right'],
      ['exhale', 'Exhale through your left nostril', 'left']
    ]
  },
  belly: {
    title: 'Belly Breathing',
    description: 'Sit supported or lie comfortably. Rest one hand on your belly and notice it rise and fall with each easy breath.',
    note: 'Use your own rhythm, or turn off self-paced mode to follow a gentle count.',
    source: 'https://www.cuh.nhs.uk/patient-information/introduction-to-relaxation/',
    sessionHint: 'Rest a hand on your belly and let your shoulders settle.',
    shape: 'belly',
    defaults: { inhale: 4, exhale: 4, rounds: 6, showCues: true, selfPaced: true, minutes: 2 },
    phases: [['inhale', 'Notice your belly rise'], ['exhale', 'Let your belly fall']]
  }
};

const get = id => document.getElementById(id);
const library = get('library');
const sessionView = get('session');
const stage = get('stage');
const message = get('stage-message');
const progress = get('progress');
const playPause = get('play-pause');
const dialog = get('setup');
const form = get('setup-form');
const formControls = form.elements;
const saved = new Map();
const countdownMs = 3000;
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

let selected;
let session;
let frame;
let resumeOnClose = false;

function writeText(element, text) {
  if (element.textContent !== text) element.textContent = text;
}

function formatTime(seconds) {
  const minutes = Math.floor(seconds / 60);
  return minutes + ':' + String(seconds % 60).padStart(2, '0');
}

function readSettings() {
  return {
    inhale: formControls.inhale.valueAsNumber,
    holdIn: formControls.holdIn.disabled ? 0 : formControls.holdIn.valueAsNumber,
    exhale: formControls.exhale.valueAsNumber,
    holdOut: formControls.holdOut.disabled ? 0 : formControls.holdOut.valueAsNumber,
    rounds: formControls.rounds.valueAsNumber,
    showCues: formControls.showCues.checked,
    beeSound: !formControls.beeSound.disabled && formControls.beeSound.checked,
    selfPaced: !formControls.selfPaced.disabled && formControls.selfPaced.checked,
    minutes: formControls.minutes.valueAsNumber
  };
}

function createTimeline(practice, settings) {
  if (settings.selfPaced) {
    const duration = settings.minutes * 60_000;
    return { phases: [{ key: 'natural', label: 'Notice each breath at your own pace', start: 0, duration }], roundMs: duration, totalMs: duration };
  }

  let roundMs = 0;
  const phases = [];
  for (const [key, label, side] of practice.phases) {
    const duration = settings[key] * 1000;
    if (duration === 0) continue;
    phases.push({ key, label, side, start: roundMs, duration });
    roundMs += duration;
  }
  return { phases, roundMs, totalMs: roundMs * settings.rounds };
}

function updateSetupControls() {
  const shape = practices[selected].shape;
  const selfPaced = shape === 'belly' && formControls.selfPaced.checked;
  get('phase-timings').hidden = selfPaced;
  get('phase-timings').disabled = selfPaced;
  get('round-options').hidden = selfPaced;
  formControls.rounds.disabled = selfPaced;
  formControls.showCues.disabled = selfPaced;
  get('minutes-option').hidden = !selfPaced;
  formControls.minutes.disabled = !selfPaced;
  formControls.inhale.max = shape === 'tide' ? 29 : 30;
  const inhale = formControls.inhale.valueAsNumber;
  formControls.exhale.min = shape === 'tide'
    ? Math.min(30, Math.max(2, Math.floor(inhale || 1) + 1))
    : 1;

  const settings = readSettings();
  const length = form.checkValidity()
    ? formatTime(createTimeline(practices[selected], settings).totalMs / 1000)
    : '—';
  writeText(get('session-length'), 'Session length ' + length);
}

function showDialog(label, description) {
  dialog.setAttribute('aria-labelledby', label);
  dialog.setAttribute('aria-describedby', description);
  dialog.returnValue = '';
  if (!dialog.open) dialog.showModal();
}

function openSetup(id) {
  selected = id;
  const practice = practices[id];
  const settings = saved.get(id) ?? practice.defaults;
  writeText(get('setup-title'), practice.title);
  writeText(get('setup-description'), practice.description);
  const isBee = practice.shape === 'bee';
  const isBelly = practice.shape === 'belly';
  writeText(get('exhale-label'), isBee ? 'Exhale with hum' : 'Exhale');
  get('bee-instructions').hidden = !isBee;
  get('practice-instructions').hidden = !practice.source;
  writeText(get('practice-note'), practice.note ?? '');
  if (practice.source) get('practice-source').href = practice.source;
  get('pace-option').hidden = !isBelly;
  formControls.selfPaced.disabled = !isBelly;
  formControls.selfPaced.checked = Boolean(settings.selfPaced);
  const minutes = settings.minutes;
  formControls.minutes.value = Number.isInteger(minutes) && minutes >= 1 && minutes <= 15 ? minutes : 2;
  formControls.beeSound.disabled = !isBee || !beeFlight.soundSupported;
  formControls.beeSound.checked = Boolean(settings.beeSound);
  get('bee-sound-option').hidden = formControls.beeSound.disabled;
  for (const name of ['inhale', 'holdIn', 'exhale', 'holdOut', 'rounds']) {
    formControls[name].value = settings[name] ?? 0;
  }
  formControls.showCues.checked = settings.showCues;
  for (const label of form.querySelectorAll('[data-hold]')) {
    label.hidden = practice.shape !== 'box';
    label.querySelector('input').disabled = label.hidden;
  }
  updateSetupControls();
  const description = isBee ? 'setup-description bee-instructions'
    : practice.source ? 'setup-description practice-instructions' : 'setup-description';
  showDialog('setup-title', description);
  (formControls.minutes.disabled ? formControls.inhale : formControls.minutes).focus();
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
  const { elapsed, totalMs, roundMs, phases, settings, status } = session;
  const shape = session.practice.shape;
  const isBee = shape === 'bee';
  let cue = '';
  let round = 1;

  if (elapsed < 0 || status === 'finished') {
    cue = status === 'finished' ? 'Session complete' : 'Starting in ' + Math.ceil(-elapsed / 1000);
    if (status === 'finished') round = settings.rounds;
    if (isBee) {
      const finished = status === 'finished';
      beeFlight.draw(finished ? 'exhale' : 'inhale', Number(finished), round, elapsed, status);
    } else {
      drawShape(settings.selfPaced ? 'natural' : 'inhale', 0);
    }
  } else {
    round = 1 + Math.floor(elapsed / roundMs);
    const position = elapsed % roundMs;
    const phase = phases.find(step => position < step.start + step.duration);
    const part = (position - phase.start) / phase.duration;
    if (isBee) {
      beeFlight.draw(phase.key, part, round, elapsed, status);
      if (phase.key === 'exhale' && status === 'running' && session.buzzedRound !== round) {
        session.buzzedRound = round;
        if (settings.beeSound) beeFlight.playBuzz();
      }
    } else {
      drawShape(phase.key, part, phase.side);
    }
    cue = phase.label;
  }

  if (status === 'paused') cue = 'Paused';
  const showCues = settings.selfPaced || settings.showCues
    || (motionPreference.matches && ['bee', 'tide', 'nostril', 'belly'].includes(shape));
  message.classList.toggle('visually-hidden', status === 'running' && elapsed >= 0 && !showCues);
  writeText(message, cue);
  writeText(get('round-label'), settings.selfPaced ? 'Self-paced' : 'Round ' + round + ' of ' + settings.rounds);
  writeText(get('elapsed-label'), formatTime(Math.floor(Math.max(0, elapsed) / 1000)) + ' / ' + formatTime(totalMs / 1000));
  progress.value = Math.max(0, elapsed) / totalMs;
}

function tick(now) {
  const elapsed = Math.max(session.elapsed, now - session.origin);
  session.elapsed = Math.min(elapsed, session.totalMs);
  if (elapsed >= session.totalMs) {
    session.status = 'finished';
    frame = undefined;
    writeText(playPause, 'Practice again');
  } else {
    frame = requestAnimationFrame(tick);
  }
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
  session.elapsed = Math.min(performance.now() - session.origin, session.totalMs - .01);
  session.status = 'paused';
  writeText(playPause, 'Resume');
  updateScreen();
}

function startSession(id, settings) {
  stopFrame();
  const practice = practices[id];
  if (practice.shape === 'bee') {
    beeFlight.stopBuzz();
    if (settings.beeSound) beeFlight.enableSound();
  }
  const timeline = createTimeline(practice, settings);
  session = { id, practice, settings, ...timeline, elapsed: -countdownMs };
  stage.dataset.shape = practice.shape;
  stage.classList.toggle('amber', practice.shape === 'box');
  writeText(get('session-title'), practice.title);
  writeText(get('session-summary'), practice.sessionHint ?? practice.description);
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

get('restart').addEventListener('click', () => startSession(session.id, session.settings));
get('session-settings').addEventListener('click', () => {
  resumeOnClose = session.status === 'running';
  if (resumeOnClose) pause();
  openSetup(session.id);
});

window.addEventListener('hashchange', handleRoute);
handleRoute();
