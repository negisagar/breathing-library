'use strict';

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
const speech = typeof SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null;
const practiceAudio = new BreathingAudioEngine();
const ambience = new Soundscape();
const audioLabPanel = get('audio-lab');
const audioLab = createAudioLab(audioLabPanel, practiceAudio);
const muteButton = get('mute-session');
const sessionVolume = get('session-volume');
const retryAudio = get('retry-audio');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const saved = new Map();
const countdownMs = 3000;
let selected;
let session;
let frame;
let phaseTimer;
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

function persistSettings(id, settings) {
  saved.set(id, settings);
  writePreference(id, settings);
}

function stopFrame() {
  clearTimeout(phaseTimer);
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
  clearTimeout(audioTimer);
  audioTimer = undefined;
  if (session?.settings.spoken) speech?.cancel();
  ambience.stopKitten();
  practiceAudio.stop(immediate);
  if (session) session.audioOrigin = undefined;
}

// Wake just before the next phase and schedule its exact start on the
// audio clock. A late callback resumes at the elapsed offset.
function scheduleAudio(current, generation) {
  if (generation !== audioGeneration || !practiceAudio.running) return;
  const elapsed = elapsedAt(current);
  const cursor = Math.max(0, elapsed, current.audioCursor);
  const finish = completionAt(current);
  if (cursor >= finish) return;
  const lead = 125;
  if (cursor <= elapsed + lead) {
    const { phase, start, end } = phaseAt(current, cursor);
    ambience.phase(practiceAudio, current.practice, phase,
      current.audioOrigin + cursor / 1000, (cursor - start) / 1000, current.settings.cues);
    current.audioCursor = end;
  }
  const next = Math.max(0, current.audioCursor);
  if (next < finish) {
    audioTimer = setTimeout(() => scheduleAudio(current, generation), Math.max(8, next - elapsed - lead));
  }
}

async function startSessionAudio(current) {
  if (!current.settings.sound || document.hidden) return;
  const generation = ++audioGeneration;
  retryAudio.hidden = true;
  try {
    const track = await ambience.prepare(practiceAudio, current.practice, current.settings);
    if (generation !== audioGeneration || session !== current || current.status !== 'running' || document.hidden) return;
    const elapsed = elapsedAt(current);
    current.audioOrigin = practiceAudio.now - elapsed / 1000;
    current.audioCursor = elapsed;
    practiceAudio.setVolume(current.settings.volume);
    practiceAudio.setMuted(current.muted);
    ambience.start(practiceAudio, track, current.practice.shape, (elapsed + countdownMs) / 1000,
      (completionAt(current) - elapsed) / 1000);
    // The lake loops at a constant gain. Kitten effects follow painted frames.
    if (current.practice.shape !== 'tide' && (track?.bed || current.practice.shape !== 'belly')) {
      scheduleAudio(current, generation);
    }
  } catch {
    if (generation !== audioGeneration || session !== current) return;
    current.origin = performance.now() - elapsedAt(current);
    stopSessionAudio(true);
    retryAudio.hidden = false;
    showControls();
  }
}

function syncAudioControls() {
  get('session-audio').hidden = !session.settings.sound && !session.settings.spoken;
  sessionVolume.value = Math.round(session.settings.volume * 100);
  syncMuteButton();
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
  utterance.rate = phase.duration < 1600 ? 1.08 : .94;
  utterance.volume = current.settings.volume;
  speech.cancel();
  if (current.settings.sound) practiceAudio.duckSpeech();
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
  if (session?.status === 'running' && !dialog.open) {
    focusTimer = setTimeout(() => sessionView.classList.add('controls-dimmed'), 3000);
  }
}

function leaveSession() {
  stopFrame();
  stopSessionAudio();
  session = undefined;
  resumeOnClose = false;
  showControls();
  syncWakeLock();
  document.querySelector('.site-header').hidden = false;
  sessionView.hidden = true;
  library.hidden = false;
}

function handleRoute() {
  const returning = session || dialog.open;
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
    if (id === 'practice-library') {
      if (returning) focusPractice();
      else get(id).scrollIntoView();
    }
  }
}

function focusPractice() {
  const card = library.querySelector('.practice-card[href="#' + selected + '"]');
  card?.focus({ preventScroll: true });
  card?.scrollIntoView({ block: 'nearest' });
}

const renderers = {
  circle: drawCircle, box: drawBox, bee: drawBee, tide: drawTide, nostril: drawNostril, belly: drawBelly
};

function renderScene(shape, phase, part, cycle, elapsed, status, previewDuration = 0) {
  const phaseKey = elapsed < 0 ? 'countdown' : phase.key;
  if (stage.dataset.shape !== shape) stage.dataset.shape = shape;
  if (stage.dataset.status !== status) stage.dataset.status = status;
  if (stage.dataset.phase !== phaseKey) {
    stage.dataset.phase = phaseKey;
    if (shape !== 'bee' && !reducedMotion.matches &&
        status === 'running' && elapsed >= 0) {
      // Keep the new cue legible from the first frame, even at one second per edge.
      message.animate([{ opacity: .68 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
    }
  }
  const fullness = breathFullness(phase.key, part);
  const action = renderers[shape]({
    phase, part, fullness, cycle, elapsed, status, previewDuration, butterflyAt: session?.butterflyAt
  });
  if (shape === 'belly' && status === 'running' && elapsed >= 0) {
    ambience.kitten(action, practiceAudio, reducedMotion.matches);
  }
}

function updateScreen() {
  const { elapsed, status } = session;
  const shape = session.practice.shape;
  let cue;
  if (elapsed < 0) {
    cue = 'Starting in ' + Math.ceil(-elapsed / 1000);
    renderScene(shape, session.timing.phases[0], 0, 1, elapsed, status);
  } else {
    if (session.pendingTiming && elapsed >= session.pendingTiming.origin) {
      session.timing = session.pendingTiming;
      session.pendingTiming = undefined;
    }
    const { phase, start, cycle } = phaseAt(session, elapsed);
    if (shape === 'belly' && cycle >= 11) {
      // Pin the visit to the eleventh breath even if the rhythm changes later.
      const { origin, cycleMs, firstCycle } = session.timing;
      session.butterflyAt ??= origin + (11 - firstCycle) * cycleMs;
    }
    const part = Math.max(0, Math.min(1, (elapsed - start) / phase.duration));
    speakPhase(session, phase, start);
    renderScene(shape, phase, part, cycle, elapsed, status);
    cue = phase.label;
  }
  if (status === 'paused') cue = 'Paused';
  if (status === 'finished') cue = session.completed ? 'Practice complete' : 'Session ended';
  writeText(message, cue);
}

// Static scenes need a wake-up only at countdown or phase boundaries.
function scheduleFrame() {
  if (reducedMotion.matches || session.elapsed < 0) {
    const elapsed = session.elapsed;
    const end = elapsed < 0 ? (Math.floor(elapsed / 1000) + 1) * 1000 : phaseAt(session, elapsed).end;
    phaseTimer = setTimeout(() => tick(performance.now()), Math.max(1, end - elapsed));
  } else {
    frame = requestAnimationFrame(tick);
  }
}

reducedMotion.addEventListener('change', () => {
  if (dialog.open) updateSetupControls();
  else if (session?.status === 'running') {
    stopFrame();
    tick(performance.now());
  } else if (session) updateScreen();
});

function tick(now) {
  session.elapsed = elapsedAt(session, now);
  const end = completionAt(session);
  if (session.elapsed >= end) {
    finishSession(end);
    return;
  }
  scheduleFrame();
  updateScreen();
}

function play() {
  session.origin = performance.now() - session.elapsed;
  session.status = 'running';
  writeText(playPause, 'Pause');
  showControls();
  syncWakeLock();
  updateScreen();
  scheduleFrame();
  startSessionAudio(session);
}

function pause(immediate = false) {
  stopFrame();
  session.elapsed = elapsedAt(session);
  stopSessionAudio(immediate);
  sessionView.classList.remove('entering');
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
  sessionView.classList.remove('entering');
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
  document.querySelector('.site-header').hidden = true;
  sessionView.classList.add('entering');
  sessionView.hidden = false;
  window.scrollTo({ top: 0, behavior: 'instant' });
  play();
  playPause.focus();
}

form.addEventListener('input', updateSetupControls);

form.addEventListener('submit', event => {
  event.preventDefault();
  restoreStage();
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
  (formControls.linked.checked ? formControls.rhythm : formControls.inhale).focus();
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
  if (dialog.open) return;
  restoreStage();
  if (dialog.returnValue === 'navigation') return;
  if (session) {
    if (resumeOnClose && session.status === 'paused') play();
    resumeOnClose = false;
    return;
  }
  if (practiceRoute(location.hash).id !== selected) return;
  history.replaceState(null, '', '#practice-library');
  if (!document.activeElement?.matches('.practice-card')) focusPractice();
});

playPause.addEventListener('click', () => {
  if (session.status === 'running') pause();
  else if (session.status === 'paused') play();
  else startSession(session.id, session.settings);
});

function syncMuteButton() {
  muteButton.dataset.muted = session.muted;
  writeText(muteButton, session.muted ? 'Unmute' : 'Mute');
}

function toggleMute() {
  session.muted = !session.muted;
  session.settings.muted = session.muted;
  syncMuteButton();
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
  stopPreviewSound(true);
  if (session?.audioOrigin !== undefined && session.status === 'running') pause(true);
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopPreviewSound(true);
    if (!audioLabPanel.hidden) audioLab.stop(true);
    if (session?.status === 'running' && (session.settings.sound || session.settings.spoken)) pause(true);
  }
  syncWakeLock();
});

for (const event of ['pointermove', 'pointerdown', 'focusin']) {
  document.addEventListener(event, () => { if (session) showControls(); }, { passive: true });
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

window.addEventListener('hashchange', handleRoute);
handleRoute();

if (/^https?:$/.test(location.protocol) && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
