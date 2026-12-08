// 竹夢初聲活動頁：標示下一場／已結束、場次分頁、複製 hashtag，並讓區塊在捲動時淡入。
// 沒有 JavaScript 時頁面內容完整可讀，這裡只做加強。
(function () {
  "use strict";

  var DAY = 24 * 60 * 60 * 1000;
  var TAIPEI_OFFSET = 8 * 60 * 60 * 1000;

  // 以臺灣日曆日計算相差天數，避免訪客裝置時區造成「還有 N 天」差一天。
  function taipeiDay(ms) {
    return Math.floor((ms + TAIPEI_OFFSET) / DAY);
  }

  function updateStatus() {
    var now = Date.now();
    var nextMarked = false;
    var shows = document.querySelectorAll(".concert-show");
    Array.prototype.forEach.call(shows, function (show) {
      if (show.hasAttribute("data-cancelled")) return;
      var start = Date.parse(show.getAttribute("data-start"));
      var end = Date.parse(show.getAttribute("data-end"));
      var badge = show.querySelector(".concert-show__status");
      if (!badge || isNaN(start) || isNaN(end)) return;

      show.classList.remove("is-past", "is-next", "is-live");
      var text = "";
      if (now >= end) {
        show.classList.add("is-past");
        if (!badge.hasAttribute("data-hide-ended-status")) text = "已結束";
      } else if (now >= start) {
        show.classList.add("is-live");
        nextMarked = true;
        text = "演出中";
      } else if (!nextMarked) {
        nextMarked = true;
        show.classList.add("is-next");
        var days = taipeiDay(start) - taipeiDay(now);
        text = "下一場・" + (days <= 0 ? "就是今天" : days === 1 ? "明天" : "還有 " + days + " 天");
      }
      badge.textContent = text;
      badge.hidden = !text;
    });
  }

  // 場次分頁：一次顯示一場，預設打開下一場（或演出中的那場）。網址帶 #show-xxx 時打開那一場。
  function setupTabs() {
    var tabs = Array.prototype.slice.call(document.querySelectorAll(".concert-tab"));
    if (!tabs.length) return;
    function panelOf(tab) { return document.getElementById(tab.getAttribute("aria-controls")); }
    function select(tab, focus) {
      tabs.forEach(function (t) {
        var on = t === tab;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        if (on) panelOf(t).removeAttribute("data-inactive");
        else panelOf(t).setAttribute("data-inactive", "");
      });
      if (focus) tab.focus();
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function (event) {
        event.preventDefault();
        select(tab);
        if (history.replaceState) history.replaceState(null, "", tab.getAttribute("href"));
      });
      tab.addEventListener("keydown", function (event) {
        var step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
        if (!step) return;
        event.preventDefault();
        select(tabs[(i + step + tabs.length) % tabs.length], true);
      });
    });
    document.documentElement.classList.add("concert-tabs-ready");
    var fromHash = tabs.filter(function (t) { return t.getAttribute("href") === location.hash; })[0];
    var upcoming = tabs.filter(function (t) {
      var show = panelOf(t).querySelector(".concert-show");
      return show && (show.classList.contains("is-next") || show.classList.contains("is-live"));
    })[0];
    select(fromHash || upcoming || tabs[0]);
  }

  function setupCoverDialog() {
    var dialog = document.querySelector(".concert-cover-dialog");
    if (!dialog || typeof dialog.showModal !== "function") return;
    var art = dialog.querySelector(".concert-cover-dialog__art");
    // 有錄影的曲目，封面改由播放視窗處理（見 setupVideoDialog）。
    document.querySelectorAll(".concert-program__cover:not([data-video-cover])").forEach(function (cover) {
      cover.setAttribute("aria-haspopup", "dialog");
      cover.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        var credit = cover.getAttribute("data-cover-credit");
        art.src = cover.querySelector("img").src;
        art.alt = credit;
        dialog.setAttribute("aria-label", credit);
        dialog.showModal();
      });
    });
    dialog.addEventListener("click", function (event) {
      if (event.target !== dialog) return;
      var bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
  }

  // 演出錄影：「聆聽」與「觀看整場錄影」在頁內播放視窗播放；曲目可用上一首／下一首切換。
  // 按住修飾鍵點擊，或瀏覽器不支援 <dialog> 時，照原本連結到 YouTube。
  function setupVideoDialog() {
    var dialog = document.querySelector(".concert-video-dialog");
    if (!dialog || typeof dialog.showModal !== "function") return;
    var heading = dialog.querySelector("h2");
    var cover = dialog.querySelector(".concert-video-dialog__cover");
    var by = dialog.querySelector(".concert-video-dialog__by");
    var player = dialog.querySelector(".concert-video-dialog__player");
    var steps = Array.prototype.slice.call(dialog.querySelectorAll(".concert-video-dialog__step"));
    var validId = /^[A-Za-z0-9_-]{11}$/;
    var queue = [];
    var index = 0;
    var opener = null;

    function play(i) {
      index = i;
      var link = queue[i];
      heading.textContent = link.getAttribute("data-video-title");
      var song = link.closest("li");
      var art = song && song.querySelector(".concert-program__cover img");
      if (art) cover.src = art.currentSrc || art.src;
      else cover.removeAttribute("src");
      cover.hidden = !art;
      var attribution = song && song.querySelector(".concert-program__attribution");
      by.textContent = attribution ? attribution.textContent : "";
      by.hidden = !attribution;
      var frame = document.createElement("iframe");
      frame.title = heading.textContent;
      frame.src = "https://www.youtube-nocookie.com/embed/" + link.getAttribute("data-video") + "?autoplay=1&playsinline=1&rel=0";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      player.replaceChildren(frame);
      steps.forEach(function (button) {
        var target = i + Number(button.getAttribute("data-step"));
        button.disabled = target < 0 || target >= queue.length;
      });
      dialog.classList.toggle("is-single", queue.length < 2);
    }

    function open(link, from) {
      var panel = link.closest(".concert-panel");
      queue = link.classList.contains("concert-program__listen") && panel
        ? Array.prototype.slice.call(panel.querySelectorAll(".concert-program__listen[data-video]"))
        : [link];
      opener = from;
      dialog.showModal();
      play(Math.max(0, queue.indexOf(link)));
    }

    function bind(trigger, link) {
      trigger.setAttribute("aria-haspopup", "dialog");
      trigger.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(link, trigger);
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-video]"), function (link) {
      if (validId.test(link.getAttribute("data-video"))) bind(link, link);
    });
    // 封面和曲名開同一支影片。
    Array.prototype.forEach.call(document.querySelectorAll("[data-video-cover]"), function (trigger) {
      var song = trigger.closest("li");
      var link = song && song.querySelector(".concert-program__listen[data-video]");
      if (link && validId.test(link.getAttribute("data-video"))) bind(trigger, link);
    });
    steps.forEach(function (button) {
      button.addEventListener("click", function () {
        play(index + Number(button.getAttribute("data-step")));
        opener = queue[index];
      });
    });
    dialog.addEventListener("close", function () {
      player.replaceChildren();
      if (opener) opener.focus({ preventScroll: true });
      opener = null;
    });
    dialog.addEventListener("click", function (event) {
      if (event.target !== dialog) return;
      var bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
  }

  // 頁尾上方的留言板：用 Guestbooks 的公開 API 讀留言、送留言，介面保持中文。
  function setupGuestbook() {
    var root = document.querySelector("[data-guestbook]");
    if (!root || !window.fetch || !window.FormData) return;
    var host = "https://guestbooks.meadow.cafe";
    var id = root.getAttribute("data-guestbook");
    var form = root.querySelector(".concert-guestbook__form");
    var button = form.querySelector("button[type=submit]");
    var status = root.querySelector(".concert-guestbook__status");
    var box = root.querySelector(".concert-guestbook__messages");
    var note = root.querySelector(".concert-guestbook__note");
    var list = root.querySelector(".concert-guestbook__list");
    var more = root.querySelector(".concert-guestbook__more");
    var page = 1;
    var loading = false;
    var dateFormat = new Intl.DateTimeFormat("zh-TW", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });

    function item(message, reply) {
      var li = document.createElement("li");
      if (reply) li.className = "is-reply";
      var meta = document.createElement("p");
      meta.className = "concert-guestbook__meta";
      var name = document.createElement("b");
      name.textContent = message.Name;
      meta.appendChild(name);
      var when = new Date(message.CreatedAt);
      if (!isNaN(when)) {
        var time = document.createElement("time");
        time.dateTime = message.CreatedAt;
        time.textContent = dateFormat.format(when);
        meta.appendChild(time);
      }
      var text = document.createElement("p");
      text.className = "concert-guestbook__text";
      text.textContent = message.Text;
      li.append(meta, text);
      return li;
    }

    function load(reset) {
      if (loading) return;
      loading = true;
      if (reset) page = 1;
      more.disabled = true;
      fetch(host + "/api/v2/get-guestbook-messages/" + id + "?page=" + page + "&limit=20")
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (data) {
          var messages = (data && data.messages) || [];
          if (reset) list.textContent = "";
          messages.forEach(function (message) {
            if (message.ParentMessageID != null) return;
            list.appendChild(item(message, false));
            (message.Replies || []).forEach(function (r) { list.appendChild(item(r, true)); });
          });
          box.hidden = false;
          note.textContent = list.children.length ? "" : "還沒有人留言，來當第一個吧。";
          more.hidden = !(data && data.pagination && data.pagination.hasNext);
          page += 1;
        })
        .catch(function () {
          box.hidden = false;
          note.textContent = "留言暫時載入不了，請稍後再重新整理。";
        })
        .then(function () {
          loading = false;
          more.disabled = false;
        });
    }

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      status.classList.remove("is-error");
      status.textContent = "送出中…";
      fetch(form.action, { method: "POST", headers: { Accept: "application/json" }, body: new FormData(form) })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (result) {
          if (!result || result.success !== true) throw new Error("rejected");
          form.reset();
          status.textContent = "謝謝你的留言！";
          load(true);
        })
        .catch(function () {
          status.classList.add("is-error");
          status.textContent = "留言沒有送出，請稍後再試一次。";
        })
        .then(function () { button.disabled = false; });
    });
    more.addEventListener("click", function () { load(false); });
    load(true);
  }

  // 「我們現場見」的 hashtag：點一下複製。
  function setupCopy() {
    Array.prototype.forEach.call(document.querySelectorAll("[data-copy]"), function (button) {
      var label = button.querySelector("[data-copy-label]");
      if (!navigator.clipboard || !label) return;
      var original = label.textContent;
      label.hidden = false;
      button.addEventListener("click", function () {
        navigator.clipboard.writeText(button.getAttribute("data-copy")).then(function () {
          label.textContent = "已複製，發文時貼上";
          button.classList.add("is-copied");
          setTimeout(function () { label.textContent = original; button.classList.remove("is-copied"); }, 2400);
        });
      });
    });
  }

  function revealOnScroll() {
    var targets = document.querySelectorAll(".concert-heading, .concert-tabs, .concert-panel, .concert-outro__grid > *");
    var query = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    if ((query && query.matches) || !("IntersectionObserver" in window)) return;
    document.documentElement.classList.add("concert-motion");
    // 訪客中途開啟「減少動態效果」時，立刻顯示所有內容。
    if (query && query.addEventListener) {
      query.addEventListener("change", function (event) {
        if (event.matches) document.documentElement.classList.remove("concert-motion");
      });
    }
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    Array.prototype.forEach.call(targets, function (el) { observer.observe(el); });
  }

  function scatterAlbumPhotos() {
    document.querySelectorAll(".concert-collage__photo").forEach(function (photo) {
      photo.style.setProperty("--dx", (Math.random() * 20 - 10).toFixed(1) + "px");
      photo.style.setProperty("--dy", (Math.random() * 20 - 10).toFixed(1) + "px");
      photo.style.setProperty("--dr", (Math.random() * 8 - 4).toFixed(1) + "deg");
    });
  }

  updateStatus();
  setupTabs();
  setupCoverDialog();
  setupVideoDialog();
  setupCopy();
  setupGuestbook();
  scatterAlbumPhotos();
  revealOnScroll();
  setInterval(updateStatus, 60 * 1000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) updateStatus();
  });
})();
