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
  var notes = {};
  try { notes = JSON.parse(document.querySelector('[data-chronology-notes]').textContent) || {}; } catch (error) { /* 沒有補充說明也照常顯示。 */ }

  // 試算表即時資料重畫後，把「活動後來怎麼了」補回還寫著「預定」的那幾筆。
  function annotate() {
    Object.keys(notes).forEach(function (id) {
      var item = root.querySelector('[data-chronology-id="' + id + '"]');
      if (!item || item.querySelector('.chronology-after')) return;
      if (item.querySelector('.chronology-event-statement').textContent.indexOf('預定') === -1) return;
      var link = document.createElement('a');
      link.className = 'chronology-after';
      link.href = notes[id].url;
      link.textContent = notes[id].text;
      item.querySelector('.chronology-event-body').append(link);
    });
  }

  function decades() { return document.querySelector('[data-chronology-decades]'); }

  function apply() {
    var words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    var items = root.querySelectorAll('[data-chronology-event]');
    var shown = 0;
    items.forEach(function (item) {
      var text = item.textContent.toLowerCase();
      var match = (!kind || item.dataset.kind === kind) && words.every(function (word) { return text.indexOf(word) !== -1; });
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
    found.textContent = filtered ? '符合 ' + shown + ' 筆，共 ' + items.length + ' 筆' : '共 ' + items.length + ' 筆';
    found.toggleAttribute('data-filtered', filtered);
    none.hidden = shown > 0;
    mark();
  }

  function choose(next) {
    kind = next;
    kinds.forEach(function (button) { button.setAttribute('aria-pressed', button.dataset.kind === kind ? 'true' : 'false'); });
    apply();
  }

  // 標示目前捲到的年代。
  function mark() {
    frame = 0;
    var current = null;
    root.querySelectorAll('.chronology-decade:not([hidden])').forEach(function (section) {
      if (!current || section.getBoundingClientRect().top <= 200) current = section;
    });
    decades().querySelectorAll('a').forEach(function (link) {
      if (current && link.getAttribute('href') === '#' + current.id) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    });
  }

  search.addEventListener('input', apply);
  kinds.forEach(function (button) { button.addEventListener('click', function () { choose(button.dataset.kind); }); });
  root.querySelector('[data-chronology-reset]').addEventListener('click', function () {
    search.value = '';
    choose('');
    search.focus();
  });
  document.addEventListener('chronology:render', function () { annotate(); apply(); });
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

  tools.hidden = false;
  annotate();
  apply();
})();
