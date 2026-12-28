'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require.resolve('../assets/js/chronology.js'), 'utf8');

function openTimeline(history, type = 'navigate') {
  const search = new EventTarget();
  search.value = '';
  const show = new EventTarget();
  show.dataset = { kind: 'show' };
  show.setAttribute = (key, value) => { show[key] = value; };
  const rows = ['show', 'event', 'show'].map((kind, index) => ({
    dataset: { kind }, textContent: index === 2 ? '其他' : '音樂會'
  }));
  const reset = new EventTarget();
  search.focus = () => {};
  const body = { matches: () => false };
  const link = {
    matches: selector => selector === '.chronology-after:focus-visible',
    closest: () => rows[0],
    focus(options) { document.activeElement = this; this.preventScroll = options.preventScroll; }
  };
  rows[0].id = 'record-1';
  rows[0].querySelector = selector => selector === '.chronology-after' ? link : null;
  const document = Object.assign(new EventTarget(), {
    body, activeElement: body, getElementById: id => rows.find(row => row.id === id),
    querySelector(selector) {
      if (selector === '[data-chronology-search]') return search;
      if (selector === '[data-chronology-reset]') return reset;
      return this;
    },
    querySelectorAll(selector) {
      if (selector === '[data-kind]') return [show];
      if (selector === '[data-chronology-event]') return rows;
      return [];
    },
    toggleAttribute() {},
    replaceChildren() {},
    getBoundingClientRect: () => ({ top: 0 })
  });
  const window = Object.assign(new EventTarget(), {
    CSS: { supports: selector => selector === 'selector(:focus-visible)' },
    history, innerHeight: 844, matchMedia: () => ({ matches: true })
  });
  const performance = { getEntriesByType: () => [{ type }] };
  vm.runInNewContext(script, { window, document, performance, getComputedStyle: () => ({}) });
  return { window, search, show, rows, reset, document, link };
}

const history = {
  state: { other: true },
  replaceState(state, title, url) {
    assert.equal(url, undefined);
    this.state = state;
  }
};
const first = openTimeline(history);
first.search.value = '音樂會';
first.show.dispatchEvent(new Event('click'));
first.document.activeElement = first.link;
first.window.dispatchEvent(new Event('pagehide'));

const returned = openTimeline(history, 'back_forward');
assert.equal(returned.document.activeElement, returned.link);
assert.equal(returned.link.preventScroll, true);
assert.equal(openTimeline(history, 'reload').link.preventScroll, undefined);
assert.equal(returned.search.value, '音樂會');
assert.equal(returned.show['aria-pressed'], 'true');
assert.deepEqual(returned.rows.map(row => row.hidden), [false, true, true]);
assert.equal(history.state.other, true);
assert.equal(openTimeline({ state: null }).search.value, '');
returned.document.activeElement = returned.document.body;
returned.reset.dispatchEvent(new Event('click'));
returned.window.dispatchEvent(new Event('pagehide'));
assert.equal(openTimeline(history).search.value, '');

// An unsupported :focus-visible selector must not interrupt the pagehide filter save.
const legacy = openTimeline(history);
legacy.window.CSS.supports = () => false;
legacy.link.matches = () => { throw new SyntaxError('unsupported selector'); };
legacy.document.activeElement = legacy.link;
legacy.search.value = '音樂會';
legacy.show.dispatchEvent(new Event('click'));
legacy.window.dispatchEvent(new Event('pagehide'));
const legacyBack = openTimeline(history, 'back_forward');
assert.equal(legacyBack.search.value, '音樂會');
assert.equal(legacyBack.show['aria-pressed'], 'true');
assert.equal(legacyBack.document.activeElement, legacyBack.document.body);
