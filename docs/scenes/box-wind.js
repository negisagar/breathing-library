'use strict';

const drawBoxWind = (() => {
  const banks = document.querySelectorAll('.box-grass svg');
  const layers = [];
  let pines;
  let lastStillPose, lastPhase, lastStep;

  // Paint the two banks once, with a repeatable arrangement of reeds and oat heads.
  function plant(bank, side) {
    let seed = 17 + side;
    function random() {
      seed = seed * 16807 % 2147483647;
      return seed / 2147483647;
    }
    function shape(parent, tag, attributes) {
      const element = document.createElementNS(bank.namespaceURI, tag);
      for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
      parent.append(element);
      return element;
    }

    const colours = ['#a9a062', '#84773d', '#59572c', '#343c20'];
    colours.forEach((colour, depth) => {
      const group = shape(bank, 'g', { opacity: .58 + depth * .13 });
      layers.push({ group, depth, side });
      let grass = '', stems = '', seeds = '';
      for (let i = 0; i < 74; i++) {
        const x = Math.round(random() * 285) - 20;
        const height = (1 - Math.max(0, x) / 365) * (1 - depth * .13);
        const h = Math.round((46 + random() * 123) * height);
        const lean = Math.round((random() - .35) * 125 * height);
        const width = 2 + Math.round(random() * 6);
        // Each curved blade tapers from its fixed base.
        grass += 'M' + x + ' 246q0 -' + Math.round(h * .78) + ' ' + lean + ' -' + h +
          'Q' + (x + width) + ' ' + Math.round(246 - h * .63) + ' ' + (x + width) + ' 246Z';
      }
      for (let i = 0; i < 7; i++) {
        const x = Math.round(12 + i * 35 + random() * 27);
        const h = Math.round((162 + random() * 84) * (1 - x / 400) * (1 - depth * .16));
        const lean = Math.round((random() - .35) * h * .56);
        stems += 'M' + x + ' 244q0 -' + Math.round(h * .5) + ' ' + lean + ' -' + h;
        for (let j = 0; j < 12; j++) {
          const t = 1 - j * .017;
          const cx = Math.round(x + lean * t * t);
          const cy = Math.round(244 - h * t);
          const dx = Math.round(lean * .09 + (j % 2 ? -1 : 1) * (2 + j * .42));
          const dy = Math.round(h * .052);
          seeds += 'M' + cx + ' ' + cy + 'q' + (dx / 2 - 2) + ' -2 ' + dx + ' -' + dy +
            'Q' + (cx + dx / 2 + 2) + ' ' + (cy - dy + 2) + ' ' + cx + ' ' + cy + 'Z';
        }
      }
      shape(group, 'path', { d: grass, fill: colour });
      shape(group, 'path', { d: stems, fill: 'none', stroke: colour, 'stroke-width': 1.4 });
      shape(group, 'path', { d: seeds, fill: ['#efcb82', '#d4ae64', '#b6a754', '#90742f'][depth] });
    });
  }

  return (phase, part, fullness, still) => {
    if (!pines) {
      banks.forEach(plant);
      pines = plantPines(document.querySelector('.box-pines'));
    }
    // Use one wind field for the whole glade. Both holds keep the final
    // pose of the preceding breath, with no animation or extra timer.
    const bend = still ? .5 : fullness;
    const resting = still || bend === 0 || bend === 1;
    if (resting && bend === lastStillPose) return;
    // Slow scenery needs at most 30 updates per second. The firefly still
    // follows each display frame. Always draw the exact hold positions.
    const step = Math.floor(part * phase.duration * .03);
    if (!resting && lastStillPose === undefined && phase === lastPhase && step === lastStep) return;
    lastPhase = phase;
    lastStep = step;
    lastStillPose = resting ? bend : undefined;
    const envelope = still ? 0 : 4 * bend * (1 - bend);
    const time = part * phase.duration / 790;
    for (const { group, depth, side } of layers) {
      const ripple = Math.sin(time + depth * .95 + side);
      const angle = (bend - .5) * (12 - depth * 1.65) + envelope * ripple * 1.8;
      group.style.transform = 'skewX(' + (side ? angle : -angle) + 'deg)';
    }
    pines(bend, envelope, time);
  };
})();
