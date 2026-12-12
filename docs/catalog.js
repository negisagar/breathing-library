'use strict';

const practices = {
  circle: {
    title: 'Circle Breathing',
    shape: 'circle',
    soundFile: 'soft-strings',
    guide: 'Breathe in as the circle grows to the outer ring. Breathe out as it softens and shrinks.',
    defaults: { inhale: 5, exhale: 5 },
    soundLabel: 'Soft strings',
    cueLabel: 'Chimes',
    defaultCues: true,
    sounds: { inhale: 'chime-in', exhale: 'chime-out' },
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale']]
  },
  box: {
    title: 'Box Breathing',
    shape: 'box',
    soundFile: 'evening-cicadas',
    guide: 'Follow the firefly. Breathe in as it rises and out as it descends. Hold gently as it crosses the top and bottom.',
    defaults: { inhale: 4, holdIn: 4, exhale: 4, holdOut: 4 },
    soundLabel: 'Distant cicadas',
    cueLabel: 'Wood chimes',
    sounds: { inhale: 'chime-in', holdIn: 'chime-hold', exhale: 'chime-out', holdOut: 'chime-hold' },
    phases: [['inhale', 'Inhale'], ['holdIn', 'Hold'], ['exhale', 'Exhale'], ['holdOut', 'Hold']]
  },
  humming: {
    title: 'Humming Bee',
    shape: 'bee',
    soundFile: 'meadow-notes',
    guide: 'Breathe in through your nose as the bee rises. Close your lips and hum softly as the bee descends. Keep humming as it rests.',
    defaults: { inhale: 3, exhale: 5 },
    soundLabel: 'Meadow notes',
    cueLabel: 'Bee hum',
    sounds: { exhale: 'bee' },
    phases: [['inhale', 'Inhale'], ['exhale', 'Hum as you exhale']]
  },
  'long-exhale': {
    title: 'Long Exhale',
    shape: 'tide',
    soundFile: 'lake-ontario',
    guide: 'Breathe in as the water rises. Breathe out slowly as it recedes, letting the ripples settle at your own pace.',
    defaults: { inhale: 3, exhale: 5 },
    soundLabel: 'Water lapping at the shore',
    sounds: {},
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale slowly']]
  },
  alternate: {
    title: 'Alternate Nostril',
    shape: 'nostril',
    soundFile: 'harmonies',
    guide: 'Fold your right index and middle fingers. Close your right nostril with your thumb to start. Breathe through the lit side. Use your ring finger to close the left.',
    defaults: { inhale: 4, exhale: 4 },
    soundLabel: 'Soft harmonies',
    cueLabel: 'Left/right chimes',
    defaultCues: true,
    sounds: { inhale: 'chime-in', exhale: 'chime-out' },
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
    soundFile: 'morning-notes',
    guide: 'Rest a hand on your belly. Let it rise gently with the quilt as you breathe in, then soften as the kitten settles.',
    defaults: { inhale: 4, exhale: 4 },
    soundLabel: 'Morning notes',
    cueLabel: 'Kitten sounds',
    sounds: {},
    phases: [['inhale', 'Inhale'], ['exhale', 'Exhale']]
  }
};
