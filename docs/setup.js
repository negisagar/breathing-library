'use strict';

// The preview borrows the single stage while playback is stopped or paused.
// Opening setup and editing sliders stay silent. Only an explicit opt-in or
// replay can audition sound, and a late download cannot outlive that preview.
let previewFrame;
let audition;

function stopPreviewSound(immediate = false) {
  if (!audition) return;
  audition = undefined;
  ambience.stopKitten();
  practiceAudio.stop(immediate);
}

async function previewSound(practice, settings, timing, origin) {
  const attempt = audition = {};
  try {
    const track = await ambience.prepare(practiceAudio, practice, settings);
    if (audition !== attempt || document.hidden || !dialog.open) return;
    const elapsed = (performance.now() - origin) / 1000;
    const remaining = timing.cycleMs / 1000 - elapsed;
    if (remaining < .2) return;
    practiceAudio.setMuted(false);
    practiceAudio.setVolume(formControls.volume.valueAsNumber / 100);
    const start = practiceAudio.now;
    ambience.start(practiceAudio, track, practice.shape, elapsed, remaining);
    for (const phase of timing.phases) {
      const delta = phase.start / 1000 - elapsed;
      if (delta + phase.duration / 1000 <= 0) continue;
      ambience.phase(practiceAudio, practice, phase, start + Math.max(0, delta),
        Math.max(0, -delta), settings.cues);
    }
  } catch {
    // The session has its own retry control if audio remains unavailable.
    if (audition === attempt) stopPreviewSound();
  }
}
const previewToggle = document.getElementById('preview-toggle');

function setPreviewPlaying(playing) {
  previewToggle.dataset.playing = playing;
  previewToggle.setAttribute('aria-label', playing ? 'Stop preview' : 'Play preview');
  previewToggle.hidden = reducedMotion.matches;
}

previewToggle.addEventListener('click', () => {
  if (previewToggle.dataset.playing === 'true') {
    cancelAnimationFrame(previewFrame);
    stopPreviewSound();
    setPreviewPlaying(false);
  } else {
    previewRhythm(practices[selected], readSettings(), true);
  }
});

function previewRhythm(practice, settings, listen = false) {
  stopPreviewSound();
  cancelAnimationFrame(previewFrame);
  const timing = createTimeline(practice, settings);
  const origin = performance.now();
  setPreviewPlaying(!reducedMotion.matches);
  if (listen && settings.sound && !settings.muted && !reducedMotion.matches) {
    previewSound(practice, settings, timing, origin);
  }
  function paint(now) {
    const done = now - origin >= timing.cycleMs;
    // Keep the bee on its flower and the lake at the end of the exhale.
    const end = practice.shape === 'bee' || practice.shape === 'tide' ? timing.cycleMs : 0;
    const elapsed = done ? end : Math.max(0, now - origin);
    const { phase, start, cycle } = phaseAt({ timing }, elapsed);
    const part = (elapsed - start) / phase.duration;
    const showBadge = done && (practice.shape === 'circle' || practice.shape === 'box');
    renderScene(practice.shape, phase, part, cycle, elapsed, showBadge ? 'preview-end' : 'running', timing.cycleMs);
    writeText(message, done ? 'Preview complete' : phase.label);
    if (!reducedMotion.matches && !done) {
      previewFrame = requestAnimationFrame(paint);
    } else {
      stopPreviewSound();
      setPreviewPlaying(false);
    }
  }
  paint(origin);
}

function restoreStage() {
  stopPreviewSound();
  cancelAnimationFrame(previewFrame);
  if (stage.parentElement === sessionView) return;
  sessionView.insertBefore(stage, stopButton.parentElement);
  if (session) updateScreen();
}

function readSettings() {
  return normalizedSettings(practices[selected], {
    inhale: formControls.inhale.valueAsNumber,
    holdIn: formControls.holdIn.valueAsNumber,
    exhale: formControls.exhale.valueAsNumber,
    holdOut: formControls.holdOut.valueAsNumber,
    linked: formControls.linked.checked,
    ambient: !formControls.sound.disabled && formControls.sound.checked,
    cues: !formControls.cues.disabled && formControls.cues.checked,
    spoken: formControls.spoken.checked,
    minutes: Number(formControls.minutes.value),
    keepAwake: formControls.keepAwake.checked,
    volume: formControls.volume.valueAsNumber / 100,
    muted: setupMuted
  });
}

function updateSetupControls(event) {
  const practice = practices[selected];
  const { shape, defaults } = practice;
  const { linked, rhythm, inhale, exhale } = formControls;
  const listen = formControls.sound.checked || formControls.cues.checked;
  get('setup-volume').hidden = !listen && !formControls.spoken.checked;
  if (event?.target === formControls.sound || event?.target === formControls.cues) {
    if (!listen) stopPreviewSound();
    else previewRhythm(practice, readSettings(), true);
    return;
  }
  if (audition && event?.target === formControls.volume) {
    practiceAudio.setVolume(formControls.volume.valueAsNumber / 100);
  }
  if (event && !event.target.closest('.timings')) return;

  rhythm.max = shape === 'box' ? 15 : 30;
  if (event?.target !== rhythm) rhythm.value = inhale.value;
  rhythm.hidden = !linked.checked;
  if (linked.checked) {
    for (const name of Object.keys(defaults)) formControls[name].value = rhythm.value;
  }
  exhale.min = timingBounds(shape, 'exhale', inhale.valueAsNumber)[0];
  for (const name of Object.keys(defaults)) {
    const field = formControls[name];
    field.hidden = linked.checked;
    const seconds = field.valueAsNumber;
    field.setAttribute('aria-valuetext', seconds + (seconds === 1 ? ' second' : ' seconds'));
    writeText(get(name + '-value'), seconds + 's');
  }
  rhythm.setAttribute('aria-valuetext', inhale.getAttribute('aria-valuetext'));
  for (const slider of form.querySelectorAll('.timings input[type=range]:not([hidden])')) {
    const fraction = (slider.valueAsNumber - slider.min) / (slider.max - slider.min || 1);
    slider.style.setProperty('--filled', fraction * 100 + '%');
  }
  const hint = get('timing-hint');
  hint.hidden = shape !== 'tide' && !(session && session.status !== 'finished');
  writeText(hint, hint.hidden ? '' : shape === 'tide' ? 'The exhale stays at least one second longer.' :
    'Your new rhythm starts with the next cycle.');
  previewRhythm(practice, readSettings());
}

function fillSetup(practice, settings) {
  setupMuted = settings.muted;
  const { sound, spoken, keepAwake, minutes, volume, inhale, exhale, linked } = formControls;
  sound.disabled = !practice.soundLabel || !practiceAudio.supported;
  sound.checked = !sound.disabled && settings.ambient;
  formControls.cues.disabled = !practice.cueLabel || !practiceAudio.supported;
  formControls.cues.checked = !formControls.cues.disabled && settings.cues;
  get('cue-option').hidden = formControls.cues.disabled;
  writeText(get('cue-label'), practice.cueLabel ?? '');
  spoken.checked = Boolean(speech && settings.spoken);
  keepAwake.checked = settings.keepAwake;
  minutes.value = String(settings.minutes);
  volume.value = Math.round(settings.volume * 100);
  get('sound-option').hidden = sound.disabled;
  get('spoken-option').hidden = !speech;
  get('wake-option').hidden = !navigator.wakeLock;
  get('link-option').hidden = !canLink(practice.shape);
  linked.checked = settings.linked;
  writeText(get('sound-label'), practice.soundLabel ?? '');
  inhale.max = timingBounds(practice.shape, 'inhale')[1];
  exhale.min = 1;
  for (const name of Object.keys(practice.defaults)) formControls[name].value = settings[name];
  for (const field of form.querySelectorAll('[data-hold]')) {
    field.hidden = practice.shape !== 'box';
    field.querySelector('input').disabled = field.hidden;
  }
  updateSetupControls();
}

function openSetup(id, query = new URLSearchParams()) {
  selected = id;
  const practice = practices[id];
  const stored = normalizedSettings(practice, saved.get(id) ?? readPreference(id));
  const settings = linkedTimings(practice, stored, query);
  const scene = stage.querySelector('.' + practice.shape + '-scene');
  for (const image of scene?.querySelectorAll('[data-href], [data-src]') ?? []) {
    const attr = image.hasAttribute('data-src') ? 'src' : 'href';
    image.setAttribute(attr, image.dataset[attr]);
    delete image.dataset[attr];
  }
  get('setup-art').append(stage);
  writeText(get('setup-title'), practice.title);
  writeText(get('setup-guide'), practice.guide);
  writeText(get('submit-setup'), session && session.status !== 'finished' ? 'Apply settings' : 'Start session');
  writeText(get('exhale-label'), practice.shape === 'bee' ? 'Exhale + hum' : 'Exhale');
  moreSettings.open = false;
  shareLink.hidden = true;
  writeText(get('copy-status'), '');
  dialog.returnValue = '';
  fillSetup(practice, settings);
  if (!dialog.open) dialog.showModal();
  const options = get('setup-options');
  options.scrollTop = 0;
  const slider = settings.linked ? formControls.rhythm : formControls.inhale;
  const fits = slider.getBoundingClientRect().bottom <= options.getBoundingClientRect().bottom;
  (fits ? slider : get('setup-title')).focus({ preventScroll: true });
}
