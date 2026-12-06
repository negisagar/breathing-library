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
  }
};

const guides = {
  'long-exhale': {
    title: 'Long Exhale',
    description: 'Try a smooth out-breath that lasts a little longer than the in-breath.',
    steps: ['Let your breathing settle before introducing a count.', 'Breathe in gently, then breathe out a little more slowly.', 'Return to your natural pace whenever you need to.'],
    source: 'https://www.asph.nhs.uk/relaxation-breathing-and-mindful-movement'
  },
  alternate: {
    title: 'Alternate Nostril',
    description: 'Nadi Shodhana alternates which nostril you breathe through.',
    steps: ['Sit comfortably and gently close the right nostril.', 'Inhale on the left, switch sides, and exhale on the right.', 'Inhale on the right, then switch back and exhale on the left.'],
    source: 'https://yoga.ayush.gov.in/uploads/assets/cyp/CYP_Book_English_2026.pdf#page=56'
  },
  belly: {
    title: 'Belly Breathing',
    description: 'Notice the movement of your abdomen with each breath.',
    steps: ['Sit supported or lie comfortably and rest one hand on your belly.', 'Notice your hand rise as you inhale and fall as you exhale.', 'Keep the breath gentle and let your shoulders rest.'],
    source: 'https://www.cuh.nhs.uk/patient-information/introduction-to-relaxation/'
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
const guideView = get('guide');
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
    beeSound: !formControls.beeSound.disabled && formControls.beeSound.checked
  };
}

function createTimeline(practice, settings) {
  let roundMs = 0;
  const phases = [];
  for (const [key, label] of practice.phases) {
    const duration = settings[key] * 1000;
    if (duration === 0) continue;
    phases.push({ key, label, start: roundMs, duration });
    roundMs += duration;
  }
  return { phases, roundMs, totalMs: roundMs * settings.rounds };
}

function updateSessionLength() {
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
  writeText(get('exhale-label'), isBee ? 'Exhale with hum' : 'Exhale');
  get('bee-instructions').hidden = !isBee;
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
  guideView.hidden = true;
  form.hidden = false;
  updateSessionLength();
  showDialog('setup-title', isBee ? 'setup-description bee-instructions' : 'setup-description');
  formControls.inhale.focus();
}

function openGuide(id) {
  selected = id;
  const guide = guides[id];
  writeText(get('guide-title'), guide.title);
  writeText(get('guide-description'), guide.description);
  get('guide-steps').replaceChildren(...guide.steps.map(text => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  }));
  get('guide-source').href = guide.source;
  form.hidden = true;
  guideView.hidden = false;
  showDialog('guide-title', 'guide-description');
  get('close-guide').focus();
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
  } else if (Object.hasOwn(guides, id)) {
    openGuide(id);
  } else {
    if (dialog.open) dialog.close('navigation');
    if (id === 'practice-library') get(id).scrollIntoView();
  }
}

function drawShape(key, part) {
  const inhale = key === 'inhale';
  const eased = (1 - Math.cos(part * Math.PI)) / 2;
  if (session.practice.shape === 'circle') {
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
  const isBee = session.practice.shape === 'bee';
  let cue = '';
  let round = 1;

  if (elapsed < 0 || status === 'finished') {
    cue = status === 'finished' ? 'Session complete' : 'Starting in ' + Math.ceil(-elapsed / 1000);
    if (status === 'finished') round = settings.rounds;
    if (isBee) {
      const finished = status === 'finished';
      beeFlight.draw(finished ? 'exhale' : 'inhale', Number(finished), round, elapsed, status);
    } else {
      drawShape('inhale', 0);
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
      drawShape(phase.key, part);
    }
    cue = phase.label;
  }

  if (status === 'paused') cue = 'Paused';
  const showCues = settings.showCues || (isBee && beeFlight.reducedMotion);
  message.classList.toggle('visually-hidden', status === 'running' && elapsed >= 0 && !showCues);
  writeText(message, cue);
  writeText(get('round-label'), 'Round ' + round + ' of ' + settings.rounds);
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

form.addEventListener('input', updateSessionLength);

form.addEventListener('submit', event => {
  event.preventDefault();
  const settings = readSettings();
  saved.set(selected, settings);
  dialog.close('start');
  startSession(selected, settings);
});

get('cancel-setup').addEventListener('click', () => dialog.close());
get('close-guide').addEventListener('click', () => dialog.close());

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
