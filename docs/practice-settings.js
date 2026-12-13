'use strict';

const preferencePrefix = 'breathing-room:';
const sessionLengths = [0, 3, 5, 10];
const timingKeys = { inhale: 'in', exhale: 'ex', holdIn: 'hi', holdOut: 'ho' };

function readPreference(key) {
  try {
    return JSON.parse(localStorage.getItem(preferencePrefix + key));
  } catch {
    return null;
  }
}

function writePreference(key, value) {
  try {
    if (value === null) localStorage.removeItem(preferencePrefix + key);
    else localStorage.setItem(preferencePrefix + key, JSON.stringify(value));
  } catch {
    // Sessions and settings still work when storage is unavailable.
  }
}

function timingBounds(shape, key, inhale) {
  if (key === 'holdIn' || key === 'holdOut') return [1, 15];
  if (shape === 'tide') return key === 'inhale' ? [1, 29] : [inhale + 1, 30];
  return [1, 30];
}

function canLink(shape) {
  return shape !== 'bee' && shape !== 'tide';
}

// A legacy zero hold becomes the shortest supported hold.
function migrateTiming(key, value) {
  return value === 0 && (key === 'holdIn' || key === 'holdOut') ? 1 : value;
}

function normalizedSettings(practice, value = {}) {
  const source = value ?? {};
  const settings = { ...practice.defaults };
  for (const key of Object.keys(timingKeys)) {
    if (!Object.hasOwn(settings, key)) continue;
    const [min, max] = timingBounds(practice.shape, key, settings.inhale);
    const number = migrateTiming(key, source[key]);
    settings[key] = Number.isInteger(number) && number >= min && number <= max
      ? number
      : Math.max(min, settings[key]);
  }
  // Earlier saves linked both layers to a single sound switch. Start the
  // two chime-led practices with just the chimes on their first upgrade.
  const legacy = typeof source.ambient !== 'boolean';
  const ambient = Boolean(practice.soundLabel && (legacy
    ? !practice.defaultCues && source.sound === true
    : source.ambient));
  const cues = Boolean(practice.cueLabel && (legacy
    ? source.cues !== false && (practice.defaultCues || source.sound === true)
    : source.cues === true));
  return {
    ...settings,
    minutes: sessionLengths.includes(source.minutes) ? source.minutes : 0,
    sound: ambient || cues,
    ambient,
    cues,
    spoken: source.spoken === true,
    keepAwake: source.keepAwake === true,
    linked: canLink(practice.shape) && source.linked !== false &&
      Object.values(settings).every(seconds => seconds === settings.inhale),
    muted: source.muted === true,
    volume: Number.isFinite(source.volume) && source.volume >= 0 && source.volume <= 1 ? source.volume : .2
  };
}

function practiceRoute(hash) {
  const [fragment, query] = hash.slice(1).split('?', 2);
  return { id: fragment === 'humming-bee' ? 'humming' : fragment, query: new URLSearchParams(query) };
}

function linkedTimings(practice, settings, query) {
  const timings = {};
  for (const [key, name] of Object.entries(timingKeys)) {
    const raw = query.get(name);
    if (!Object.hasOwn(practice.defaults, key) || !/^\d{1,2}$/.test(raw ?? '')) continue;
    const value = migrateTiming(key, Number(raw));
    const [min, max] = timingBounds(practice.shape, key, timings.inhale ?? settings.inhale);
    if (value >= min && value <= max) timings[key] = value;
  }
  return normalizedSettings(practice, { ...settings, ...timings });
}

function shareHash(id, practice, settings) {
  settings = normalizedSettings(practice, settings);
  const query = new URLSearchParams();
  for (const [key, name] of Object.entries(timingKeys)) {
    if (Object.hasOwn(practice.defaults, key)) query.set(name, settings[key]);
  }
  return '#' + id + '?' + query.toString();
}
