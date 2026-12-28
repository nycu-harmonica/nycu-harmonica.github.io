'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const events = {};
let finished = false;
const link = {};
const toggle = {
  addEventListener(type, fn) { events[type] = fn; },
  setAttribute(name, value) { this[name] = value; },
  focus() { document.activeElement = this; }
};
const nav = {
  classList: {
    toggle(name, value) { this[name] = value; },
    contains(name) { return !!this[name]; }
  },
  contains(target) { return target === link; },
  querySelector() { return null; },
  getAnimations() { return [{ finish() { finished = true; } }]; }
};
const document = {
  documentElement: { classList: { toggle() {} } },
  getElementById(id) { return { 'nav-toggle': toggle, 'site-nav': nav }[id]; },
  addEventListener(type, fn) { if (type !== 'click') events[type] = fn; },
  querySelectorAll() { return []; }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../assets/js/site.js'), 'utf8'), {
  document, window: { innerWidth: 390, innerHeight: 844, addEventListener() {} },
  getComputedStyle: () => ({ fontSize: '16px' }),
  requestAnimationFrame() {}
});

function tabTo(target, shiftKey = false) {
  events.keydown({ key: 'Tab', shiftKey });
  document.activeElement = target;
  events.focusin?.({ target });
}

for (const reverse of [false, true]) {
  toggle.focus();
  events.click();
  tabTo(link);
  if (reverse) tabTo(toggle, true);
  assert.equal(toggle['aria-expanded'], 'true');
  finished = false;
  const outside = {};
  tabTo(outside, reverse);
  assert.equal(toggle['aria-expanded'], 'false');
  assert.equal(nav.classList.contains('open'), false);
  assert.equal(document.activeElement, outside);
  // A second key can arrive before the next paint. The panel must already be hidden.
  assert.equal(finished, true);
  tabTo(toggle, !reverse);
  assert.equal(toggle['aria-expanded'], 'false');
}

toggle.focus();
events.click();
tabTo(link);
events.keydown({ key: 'Escape' });
assert.equal(toggle['aria-expanded'], 'false');
assert.equal(document.activeElement, toggle);
