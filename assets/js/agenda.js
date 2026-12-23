// 活動清單是定期同步的快照：在瀏覽器端隱藏已結束的活動，並標出進行中的活動。
(function () {
  'use strict';

  var list = document.querySelector('[data-agenda]');
  var empty = document.querySelector('[data-agenda-empty]');
  if (!list || !empty) return;

  var timer = 0;

  function refresh() {
    var now = Date.now();
    var next = Infinity;
    var left = 0;
    list.querySelectorAll('[data-agenda-item]').forEach(function (item) {
      var from = Date.parse(item.dataset.from);
      var until = Date.parse(item.dataset.until);
      var ended = until < now;
      if (!ended) left += 1;
      // 首頁只列最近六項，其餘在完整行事曆。
      item.hidden = ended || left > 6;
      item.classList.toggle('is-now', !ended && from <= now);
      if (from > now) next = Math.min(next, from);
      else if (!ended) next = Math.min(next, until);
    });
    list.hidden = !left;
    empty.hidden = left > 0;
    // 頁面一直開著時，在下一個活動開始或結束的時刻更新。
    window.clearTimeout(timer);
    if (next !== Infinity) timer = window.setTimeout(refresh, Math.min(next - now + 1000, 6 * 60 * 60 * 1000));
  }

  refresh();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
})();
