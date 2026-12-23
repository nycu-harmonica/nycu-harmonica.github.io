// 活動清單是定期同步的快照：在瀏覽器端隱藏已結束的活動，並標出進行中的活動。
(function () {
  'use strict';

  var list = document.querySelector('[data-agenda]');
  var empty = document.querySelector('[data-agenda-empty]');
  if (!list || !empty) return;

  function refresh() {
    var now = Date.now();
    var left = 0;
    list.querySelectorAll('[data-agenda-item]').forEach(function (item) {
      var ended = Date.parse(item.dataset.until) < now;
      item.hidden = ended;
      if (!ended) left += 1;
      item.classList.toggle('is-now', !ended && Date.parse(item.querySelector('time').dateTime) <= now);
    });
    list.hidden = !left;
    empty.hidden = left > 0;
  }

  refresh();
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh(); });
})();
