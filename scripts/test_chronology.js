'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync(require.resolve('../assets/js/chronology.js'), 'utf8');

function openTimeline(history) {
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
  const document = Object.assign(new EventTarget(), {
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
    history, innerHeight: 844, matchMedia: () => ({ matches: true })
  });
  vm.runInNewContext(script, { window, document, getComputedStyle: () => ({}) });
  return { window, search, show, rows, reset };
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
first.window.dispatchEvent(new Event('pagehide'));

const returned = openTimeline(history);
assert.equal(returned.search.value, '音樂會');
assert.equal(returned.show['aria-pressed'], 'true');
assert.deepEqual(returned.rows.map(row => row.hidden), [false, true, true]);
assert.equal(history.state.other, true);
assert.equal(openTimeline({ state: null }).search.value, '');
returned.reset.dispatchEvent(new Event('click'));
returned.window.dispatchEvent(new Event('pagehide'));
assert.equal(openTimeline(history).search.value, '');
