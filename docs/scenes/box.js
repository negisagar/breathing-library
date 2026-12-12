'use strict';

function drawBox({ phase, part }) {
  const { key } = phase;
  const x = key === 'holdIn' ? part : key === 'holdOut' ? 1 - part : Number(key === 'exhale');
  const y = key === 'inhale' ? 1 - part : key === 'exhale' ? part : Number(key === 'holdOut');
  stage.style.setProperty('--dot-x', x * 100 + '%');
  stage.style.setProperty('--dot-y', y * 100 + '%');
  stage.style.setProperty('--box-fill', 1 - y);
  stage.style.setProperty('--motion-fade', 1 - .62 * y);
}
