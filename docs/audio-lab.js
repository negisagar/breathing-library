'use strict';

function createAudioLab(panel, audio) {
  const form = panel.querySelector('form');
  const fields = form.elements;
  const progress = panel.querySelector('progress');
  const feedback = panel.querySelector('[role="status"]');
  let frame;
  let token = 0;

  function stop(immediate = false) {
    token++;
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    audio.stop(immediate);
    progress.value = 0;
    feedback.textContent = '';
  }

  form.addEventListener('submit', async event => {
    event.preventDefault();
    stop();
    const attempt = token;
    const sound = fields.sound.value;
    const duration = fields.duration.valueAsNumber;
    const preset = fields.preset.value;
    try {
      await audio.unlock(sound);
      if (attempt !== token || panel.hidden || document.hidden) return;
      audio.setVolume(fields.volume.valueAsNumber / 100);
      audio.setMuted(false);
      const { start, end } = audio.playPhase({ sound, duration, preset });
      feedback.textContent = 'Playing';
      function render() {
        progress.value = Math.max(0, Math.min(1, (audio.now - start) / duration));
        if (audio.now < end) frame = requestAnimationFrame(render);
        else {
          frame = undefined;
          audio.stop();
          feedback.textContent = 'Finished';
        }
      }
      render();
    } catch {
      if (attempt === token) feedback.textContent = 'Sound could not start. Select Play to try again.';
    }
  });

  fields.volume.addEventListener('input', () => {
    if (frame !== undefined) audio.setVolume(fields.volume.valueAsNumber / 100);
  });
  panel.querySelector('#stop-audition').addEventListener('click', () => stop());
  return { stop };
}
