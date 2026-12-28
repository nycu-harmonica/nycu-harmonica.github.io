// 編年史：搜尋、類型篩選與年代標示。沒有 JavaScript 時，完整時間軸照常可讀。
(function () {
  'use strict';

  var tools = document.querySelector('[data-chronology-tools]');
  var root = document.querySelector('[data-sheet-chronology]');
  if (!tools || !root) return;
  var search = tools.querySelector('[data-chronology-search]');
  var kinds = Array.from(tools.querySelectorAll('[data-kind]'));
  var found = tools.querySelector('[data-chronology-found]');
  var none = root.querySelector('[data-chronology-none]');
  var kind = '';
  var frame = 0;

  var more = tools.querySelector('[data-chronology-more]');
  var jumpBox = document.querySelector('[data-chronology-jump]');
  var jump = jumpBox.querySelector('select');

  function decades() { return document.querySelector('[data-chronology-decades]'); }

  function apply() {
    var words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var items = root.querySelectorAll('[data-chronology-event]');
    var shown = 0;
    items.forEach(function (item) {
      var text = item.textContent.toLowerCase();
      var match = (!kind || (kind === 'key' ? item.classList.contains('is-key') : item.dataset.kind === kind)) && words.every(function (word) { return text.indexOf(word) !== -1; });
      item.hidden = !match;
      if (match) shown += 1;
    });
    root.querySelectorAll('.chronology-decade').forEach(function (section) {
      var count = section.querySelectorAll('[data-chronology-event]:not([hidden])').length;
      section.hidden = !count;
      var link = decades().querySelector('a[href="#' + section.id + '"]');
      if (!link) return;
      link.toggleAttribute('data-empty', !count);
      if (count) link.removeAttribute('aria-disabled'); else link.setAttribute('aria-disabled', 'true');
      link.querySelector('.chronology-decade-count').firstChild.textContent = String(count);
    });
    var filtered = Boolean(kind || words.length);
    found.textContent = filtered ? '符合 ' + shown + '／' + items.length + ' 筆' : '共 ' + items.length + ' 筆';
    found.toggleAttribute('data-filtered', filtered);
    none.hidden = shown > 0;
    listDecades();
    mark();
  }

  // 換一批紀錄時短暫淡入，看得出清單已經更新；減少動態時直接切換。
  function refreshed() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    root.querySelector('[data-sheet-chronology-list]').animate([{ opacity: 0.3 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
  }

  function choose(next) {
    kind = next;
    kinds.forEach(function (button) { button.setAttribute('aria-pressed', button.dataset.kind === kind ? 'true' : 'false'); });
    apply();
    refreshed();
  }

  // 標示目前捲到的年代。
  function mark() {
    frame = 0;
    var current = null;
    root.querySelectorAll('.chronology-decade:not([hidden])').forEach(function (section) {
      // 門檻跟著跳轉的停留位置走，文字放大後也不會認成上一個年代。
      var line = Math.max(200, parseFloat(getComputedStyle(section).scrollMarginTop) + 24);
      if (!current || section.getBoundingClientRect().top <= line) current = section;
    });
    decades().querySelectorAll('a').forEach(function (link) {
      if (current && link.getAttribute('href') === '#' + current.id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
    if (current) jump.value = current.id;
  }

  // 手機的年代選單：列出每個年代與符合的筆數，沒有符合紀錄的不能選。
  function listDecades() {
    var options = Array.from(root.querySelectorAll('.chronology-decade')).map(function (section) {
      var count = section.querySelectorAll('[data-chronology-event]:not([hidden])').length;
      var option = document.createElement('option');
      option.value = section.id;
      option.textContent = section.querySelector('h2').textContent + '（' + count + ' 筆）';
      option.disabled = !count;
      return option;
    });
    jump.replaceChildren.apply(jump, options);
  }

  jump.addEventListener('change', function () {
    var section = document.getElementById(jump.value);
    if (!section) return;
    // 不改網址錨點：焦點要留在選單上，用方向鍵逐項切換才不會中斷。標題提示改由 class 觸發。
    section.scrollIntoView({ behavior: 'instant' });
    window.history.replaceState(null, '', '#' + section.id);
    section.classList.add('is-found');
    window.setTimeout(function () { section.classList.remove('is-found'); }, 1500);
  });
  search.addEventListener('input', apply);
  kinds.forEach(function (button) { button.addEventListener('click', function () { choose(button.dataset.kind); }); });
  root.querySelector('[data-chronology-reset]').addEventListener('click', function () {
    search.value = '';
    choose('');
    search.focus();
  });
  // 開始篩選或搜尋時，把工具列捲到頁首下方，結果才會出現在畫面裡，不會停在頁首。
  function showResults() {
    var bar = document.querySelector('.site-header');
    var top = tools.getBoundingClientRect().top - (getComputedStyle(bar).position === 'sticky' ? bar.offsetHeight : 0) - 12;
    if (top < window.innerHeight * 0.25) return;
    window.scrollBy({ top: top, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
  }
  search.addEventListener('input', function () { if (search.value.trim()) showResults(); });
  kinds.forEach(function (button) { button.addEventListener('click', function () { if (kind) showResults(); }); });
  document.addEventListener('chronology:render', apply);
  // 文字放大時類型與年代會佔滿好幾排，先收起來，第一筆紀錄就在畫面裡。
  more.addEventListener('click', function () {
    var open = more.getAttribute('aria-expanded') !== 'true';
    more.setAttribute('aria-expanded', String(open));
    document.querySelector('.page-body').classList.toggle('is-filtering', open);
  });
  window.addEventListener('scroll', function () {
    if (!frame) frame = window.requestAnimationFrame(mark);
  }, { passive: true });
  // 跳年代時直接到位，不一路捲過幾十筆；目標標題短暫提示。
  document.addEventListener('click', function (event) {
    var link = event.target.closest('[data-chronology-decades] a');
    if (!link) return;
    if (link.hasAttribute('data-empty')) { event.preventDefault(); return; }
    document.documentElement.style.scrollBehavior = 'auto';
    window.setTimeout(function () { document.documentElement.style.scrollBehavior = ''; }, 200);
  });

  // 篩選和鍵盤離開的位置只留在這筆瀏覽紀錄，不寫進分享網址。
  window.addEventListener('pagehide', function () {
    var link = document.activeElement;
    var row = link && window.CSS && window.CSS.supports && window.CSS.supports('selector(:focus-visible)') &&
      link.matches('.chronology-after:focus-visible') && link.closest('[data-chronology-event]');
    var filters = search.value || kind || row ? { query: search.value, kind: kind } : null;
    if (row) filters.record = row.id;
    var state = Object.assign({}, window.history.state);
    if (!filters && !state.chronology) return;
    state.chronology = filters;
    window.history.replaceState(state, '');
  });

  tools.hidden = false;
  jumpBox.hidden = false;
  var saved = window.history.state && window.history.state.chronology;
  if (saved && (saved.query || saved.kind)) {
    search.value = saved.query;
    choose(saved.kind);
  } else {
    apply();
  }

  // 重建頁面後讓下一次 Tab 從原紀錄繼續，捲動仍交由瀏覽器還原。
  var entry = saved && saved.record && performance.getEntriesByType('navigation')[0];
  if (entry && entry.type === 'back_forward' && document.activeElement === document.body) {
    var record = document.getElementById(saved.record);
    var link = record && !record.hidden && record.querySelector('.chronology-after');
    if (link) link.focus({ preventScroll: true });
  }
})();
