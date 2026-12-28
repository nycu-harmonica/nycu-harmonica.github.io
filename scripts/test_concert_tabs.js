// Run with node scripts/test_concert_tabs.js. No player, network or event data.
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const listeners = {};
const panels = {};
const location = { hash: '#show-b' };
const document = {
  documentElement: { classList: { add() {} } },
  getElementById: id => panels[id],
  querySelector: () => null,
  querySelectorAll: selector => selector === '.concert-tab' ? tabs : [],
  addEventListener() {},
};
const tabs = ['a', 'b'].map(id => {
  const show = { classList: { contains: () => false }, scrollIntoView() { this.scrolled = true; } };
  panels[id] = {
    show,
    querySelector: () => show,
    setAttribute() { this.hidden = true; },
    removeAttribute() { this.hidden = false; },
  };
  return {
    href: '#show-' + id, 'aria-controls': id,
    getAttribute(key) { return this[key]; },
    setAttribute(key, value) { this[key] = value; },
    addEventListener(type, fn) { this[type] = fn; },
    focus() { document.activeElement = this; },
  };
});
const history = { replaceState(state, title, hash) { location.hash = hash; } };
vm.runInNewContext(fs.readFileSync('assets/js/concert.js', 'utf8'), {
  document, history, location, setInterval() {},
  window: { addEventListener(type, fn) { listeners[type] = fn; } },
});
function selected(id) {
  assert.equal(location.hash, '#show-' + id);
  assert.deepEqual(tabs.map(tab => tab.tabIndex), id === 'a' ? [0, -1] : [-1, 0]);
  assert.deepEqual(tabs.map(tab => tab['aria-selected']), tabs.map(tab => String(tab.tabIndex === 0)));
  assert.equal(panels.a.hidden, id !== 'a');
  assert.equal(panels.b.hidden, id !== 'b');
}

selected('b');
tabs[1].keydown({ key: 'ArrowRight', preventDefault() {} });
selected('a');
assert.equal(document.activeElement, tabs[0]);
tabs[0].keydown({ key: 'ArrowLeft', altKey: true, preventDefault: assert.fail });
selected('a');
location.hash = '#show-b';
listeners.hashchange();
selected('b');
assert.ok(panels.b.show.scrolled);
location.hash = '#shows';
listeners.hashchange();
assert.equal(location.hash, '#shows');
assert.equal(panels.b.hidden, false);
tabs[0].click({ preventDefault() {} });
selected('a');
