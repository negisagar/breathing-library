const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const read = file => fs.readFileSync(path.join(__dirname, '../docs', file), 'utf8');

test('each practice has one direct library link with no preset timing or session', () => {
  const practices = vm.runInNewContext(read('catalog.js') + '\npractices');
  const cards = [...read('index.html').matchAll(/<a class="practice-card[^"]*" href="#([^"]+)"/g)];
  assert.deepEqual(cards.map(match => match[1]).sort(), Object.keys(practices).sort());
});

test('the header identifies the other view and remembers the choice across visits', () => {
  const store = new Map();
  function visit() {
    const label = {};
    const toggle = {
      addEventListener(event, listener) { this[event] = listener; },
      setAttribute(name, value) { this[name] = value; },
      querySelector: () => label
    };
    const root = { dataset: {}, classList: { add() {} } };
    const elements = { 'theme-toggle': toggle, 'theme-color': {} };
    vm.runInNewContext(read('practice-settings.js') + '\n' + read('library.js'), {
      document: { documentElement: root, getElementById: id => elements[id], querySelector: () => ({}) },
      localStorage: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) },
      matchMedia: () => ({ addEventListener() {} }),
      IntersectionObserver: class { observe() {} }
    });
    return {
      click: toggle.click,
      view: () => [root.dataset.theme, label.textContent, toggle['aria-label'], elements['theme-color'].content]
    };
  }
  const dawn = ['dawn', 'Dusk', 'Switch to dusk', '#101c18'];
  const dusk = ['dusk', 'Dawn', 'Switch to dawn', '#111a24'];
  const first = visit();
  assert.deepEqual(first.view(), dawn);
  first.click();
  assert.deepEqual(first.view(), dusk);
  const next = visit();
  assert.deepEqual(next.view(), dusk);
  next.click();
  assert.deepEqual(visit().view(), dawn);
});
