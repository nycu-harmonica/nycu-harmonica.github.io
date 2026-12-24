// 竹夢初聲活動頁：標示下一場／已結束、場次分頁、播放錄影、留言板，並讓區塊在捲動時淡入。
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

  // 場次和曲目連結都要打開對應的分頁。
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
      if (focus) {
        tab.focus();
        history.replaceState(null, "", tab.getAttribute("href"));
      }
    }
    var tablist = tabs[0].parentElement;
    tablist.setAttribute("role", "tablist");
    tabs.forEach(function (tab, i) {
      tab.setAttribute("role", "tab");
      panelOf(tab).setAttribute("role", "tabpanel");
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
    function tabFromHash() {
      var target = document.getElementById(location.hash.slice(1));
      return tabs.find(function (tab) { return panelOf(tab).contains(target); });
    }
    var upcoming = tabs.filter(function (t) {
      var show = panelOf(t).querySelector(".concert-show");
      return show && (show.classList.contains("is-next") || show.classList.contains("is-live"));
    })[0];
    select(tabFromHash() || upcoming || tabs[0]);

    // 看見場次或準備切換時，先載入並解碼另一場的縮圖。
    var observer;
    function warmThumbnails() {
      if (observer) observer.disconnect();
      tablist.removeEventListener("pointerenter", warmThumbnails);
      tablist.removeEventListener("focusin", warmThumbnails);
      document.querySelectorAll(".concert-panel[data-inactive] img").forEach(function (img) {
        img.loading = "eager";
        if (img.decode) img.decode().catch(function () {});
      });
    }
    tablist.addEventListener("pointerenter", warmThumbnails);
    tablist.addEventListener("focusin", warmThumbnails);
    if ("IntersectionObserver" in window) {
      observer = new IntersectionObserver(function (entries) {
        if (entries.some(function (entry) { return entry.isIntersecting; })) warmThumbnails();
      });
      observer.observe(document.getElementById("shows"));
    }

    window.addEventListener("hashchange", function () {
      var tab = tabFromHash();
      if (tab && panelOf(tab).hasAttribute("data-inactive")) {
        select(tab);
        document.getElementById(location.hash.slice(1)).scrollIntoView();
      }
    });
  }

  // 頁面讀完後先備好目前場次的錄影與相簿縮圖，從主視覺跳過去時不會先看到空色塊。
  function warmCovers() {
    document.querySelectorAll(".concert-panel:not([data-inactive]) :is(.concert-recording, .concert-album) img").forEach(function (img) {
      img.loading = "eager";
      if (img.decode) img.decode().catch(function () {});
    });
  }
  if (document.readyState === "complete") warmCovers();
  else window.addEventListener("load", warmCovers);

  // 名單在手機預設收合（見 single.html 的行內程式）；畫面變寬時一律攤開。
  var wideNames = window.matchMedia("(min-width: 640px)");
  // 寬螢幕的標題不是按鈕：不能聚焦，也不會被 Enter 或空白鍵收掉。
  function openNames() {
    document.querySelectorAll(".concert-fold").forEach(function (fold) {
      if (wideNames.matches) fold.open = true;
      fold.querySelector("summary").tabIndex = wideNames.matches ? -1 : 0;
    });
  }
  document.querySelectorAll(".concert-fold > summary").forEach(function (summary) {
    summary.addEventListener("click", function (event) { if (wideNames.matches) event.preventDefault(); });
  });
  if (wideNames.addEventListener) wideNames.addEventListener("change", openNames);
  else if (wideNames.addListener) wideNames.addListener(openNames);
  openNames();

  // 原生 details 在停用 JavaScript 時仍可逐首查閱。
  function setupCast() {
    document.querySelectorAll(".concert-score").forEach(function (score) {
      var button = score.querySelector(".concert-program__toggle");
      var lists = Array.from(score.querySelectorAll(".concert-cast"));
      if (!button || !lists.length) return;
      function allOpen() { return lists.every(function (list) { return list.open; }); }
      function update() {
        button.textContent = allOpen() ? "收起演出者" : "看全部演出者";
      }
      button.hidden = false;
      button.addEventListener("click", function () {
        var open = !allOpen();
        lists.forEach(function (list) { list.open = open; });
      });
      score.addEventListener("toggle", update, true);
      update();
    });
  }

  function setupCoverDialog() {
    var dialog = document.querySelector(".concert-cover-dialog");
    if (!dialog || typeof dialog.showModal !== "function") return;
    var art = dialog.querySelector(".concert-cover-dialog__art");
    // 有錄影的曲目，封面改由播放視窗處理（見 setupVideoDialog）。
    document.querySelectorAll("a[data-cover-credit]").forEach(function (cover) {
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
    var show = dialog.querySelector(".concert-video-dialog__show");
    var position = dialog.querySelector("#concert-video-position");
    var cover = dialog.querySelector(".concert-video-dialog__cover");
    var by = dialog.querySelector(".concert-video-dialog__by");
    var external = dialog.querySelector(".concert-video-dialog__external");
    var player = dialog.querySelector(".concert-video-dialog__player");
    var loading = dialog.querySelector(".concert-video-dialog__loading");
    var steps = Array.prototype.slice.call(dialog.querySelectorAll(".concert-video-dialog__step"));
    var validId = /^[A-Za-z0-9_-]{11}$/;
    var queue = [];
    var index = 0;
    var opener = null;
    var pending;

    function play(i) {
      index = i;
      var link = queue[i];
      external.href = link.href;
      show.textContent = link.getAttribute("data-video-position") || "";
      show.hidden = !show.textContent;
      position.hidden = queue.length < 2 || !!link.closest(".is-unordered");
      position.textContent = position.hidden ? "" : (i + 1) + "／" + queue.length;
      heading.textContent = link.getAttribute("data-video-title");
      var song = link.closest("li");
      var art = song && song.querySelector(".concert-program__cover img");
      if (art) cover.src = art.currentSrc || art.src;
      else cover.removeAttribute("src");
      cover.hidden = !art;
      var attribution = song && song.querySelector(".concert-program__attribution");
      by.textContent = attribution ? attribution.textContent : "";
      by.hidden = !attribution;
      steps.forEach(function (button) {
        var target = i + Number(button.getAttribute("data-step"));
        button.disabled = target < 0 || target >= queue.length;
      });
      dialog.classList.toggle("is-single", queue.length < 2);
      loading.textContent = "正在載入影片…";
      player.replaceChildren();
      clearTimeout(pending);
      // 先讓視窗和曲名出現，下一輪再載入播放器：點下去立刻有反應。
      pending = setTimeout(function () { load(link); }, 30);
    }

    function load(link) {
      if (!dialog.open) return;
      var frame = document.createElement("iframe");
      frame.title = heading.textContent;
      frame.src = "https://www.youtube-nocookie.com/embed/" + link.getAttribute("data-video") + "?autoplay=1&playsinline=1&rel=0";
      frame.allow = "autoplay; encrypted-media; picture-in-picture; fullscreen";
      frame.allowFullscreen = true;
      frame.referrerPolicy = "strict-origin-when-cross-origin";
      frame.addEventListener("load", function () {
        if (frame.parentNode !== player) return;
        // 文字和播放器在同一刻交換，不疊影也不留黑畫面。
        loading.textContent = "";
        frame.classList.add("is-ready");
      });
      player.replaceChildren(frame);
    }

    function open(link) {
      var panel = link.closest(".concert-panel");
      queue = link.classList.contains("concert-program__listen") && panel
        ? Array.prototype.slice.call(panel.querySelectorAll(".concert-program__listen[data-video]"))
        : [link];
      opener = link;
      play(Math.max(0, queue.indexOf(link)));
      dialog.showModal();
    }

    function bind(link) {
      link.setAttribute("aria-haspopup", "dialog");
      link.addEventListener("click", function (event) {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        open(link);
      });
    }

    Array.prototype.forEach.call(document.querySelectorAll("[data-video]"), function (link) {
      if (validId.test(link.getAttribute("data-video"))) bind(link);
    });
    steps.forEach(function (button) {
      button.addEventListener("click", function () {
        play(index + Number(button.getAttribute("data-step")));
        if (button.disabled) steps.find(function (step) { return !step.disabled; }).focus();
      });
    });
    dialog.addEventListener("close", function () {
      clearTimeout(pending);
      player.replaceChildren();
      loading.textContent = "";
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
    var skeleton = root.querySelector(".concert-guestbook__skeleton");
    var list = root.querySelector(".concert-guestbook__list");
    var more = root.querySelector(".concert-guestbook__more");
    var page = 1;
    var request;
    var seen = new Set(); // 已經顯示過的留言編號
    var sent = [];
    var waiting = "留言已送出，通過自動檢查後會公開。";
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

    // 送出成功只代表已收到。等公開清單傳回同名、同文的留言，再換成正式項目。
    function showSent(posted) {
      var message = { Name: posted.get("name"), Text: posted.get("text") };
      var li = item(message, false);
      var label = document.createElement("span");
      label.textContent = "剛送出";
      li.className = "is-sent";
      li.querySelector(".concert-guestbook__meta").append(label);
      var hint = document.createElement("p");
      hint.className = "concert-guestbook__hint";
      hint.append("這是你", document.createElement("wbr"), "剛送出的內容。", document.createElement("wbr"),
        "稍後可", document.createElement("wbr"), "重新整理頁面，", document.createElement("wbr"), "確認留言", document.createElement("wbr"), "是否已公開。");
      li.append(hint);
      sent.unshift({ message: message, element: li, at: Date.now(), seen: new Set(seen) });
      list.prepend(li);
    }

    function sameText(a, b) {
      return a.trim().replace(/\r\n/g, "\n") === b.trim().replace(/\r\n/g, "\n");
    }

    function load(reset) {
      // 留言送出後直接重新載入，避免較早的讀取結果蓋掉新留言。
      if (request) request.abort();
      var controller = new AbortController();
      request = controller;
      var timeout = setTimeout(function () { controller.abort(); }, 10000);
      if (reset) page = 1;
      box.hidden = false;
      more.disabled = true;
      more.hidden = true;
      note.classList.remove("is-error");
      skeleton.hidden = false;
      note.textContent = "正在載入留言…";
      fetch(host + "/api/v2/get-guestbook-messages/" + id + "?page=" + page + "&limit=20", { signal: controller.signal })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (data) {
          if (controller !== request) return;
          var messages = data.messages;
          if (!Array.isArray(messages)) throw new Error("Invalid messages");
          if (reset) list.replaceChildren(...sent.map(function (entry) { return entry.element; }));
          messages.forEach(function (message) {
            if (message.ParentMessageID != null) return;
            seen.add(message.ID);
            var match = sent.findIndex(function (entry) {
              // 送出前就看過的，或明顯更早的同名同文留言都不算；容許兩邊時鐘差五分鐘。
              return !entry.seen.has(message.ID) && Date.parse(message.CreatedAt) > entry.at - 5 * 60 * 1000 &&
                sameText(entry.message.Name, message.Name) && sameText(entry.message.Text, message.Text);
            });
            if (match === 0 && status.textContent === waiting) status.textContent = "留言已公開，謝謝你！";
            if (match !== -1) sent.splice(match, 1)[0].element.remove();
            list.appendChild(item(message, false));
            (message.Replies || []).forEach(function (r) { list.appendChild(item(r, true)); });
          });
          note.textContent = list.children.length ? "" : "還沒有人留言。想對演出者說些什麼呢？";
          more.textContent = "看更多留言";
          more.hidden = !(data.pagination && data.pagination.hasNext);
          page += 1;
        })
        .catch(function () {
          if (controller !== request) return;
          note.classList.add("is-error");
          note.replaceChildren("暫時無法載入留言。", document.createElement("br"), "你仍可試著送出留言。");
          more.textContent = "重新載入留言";
          more.hidden = false;
        })
        .then(function () {
          clearTimeout(timeout);
          if (controller !== request) return;
          skeleton.hidden = true;
          request = null;
          more.disabled = false;
        });
    }

    var label = button.textContent;
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (button.disabled) return;
      button.disabled = true;
      status.classList.remove("is-error");
      button.textContent = "送出中…";
      status.textContent = "請稍候";
      var posted = new FormData(form);
      fetch(form.action, { method: "POST", headers: { Accept: "application/json" }, body: posted })
        .then(function (response) {
          if (!response.ok) throw new Error("HTTP " + response.status);
          return response.json();
        })
        .then(function (result) {
          if (!result || result.success !== true) throw new Error("rejected");
          if (form.elements.name.value === posted.get("name") && form.elements.text.value === posted.get("text")) form.reset();
          status.textContent = waiting;
          showSent(posted);
          load(true);
        })
        .catch(function () {
          status.classList.add("is-error");
          status.textContent = "⚠ 留言未送出，請再試一次。";
        })
        .then(function () {
          button.disabled = false;
          button.textContent = label;
        });
    });
    form.addEventListener("input", function () {
      if (!button.disabled) status.textContent = "";
    });
    more.addEventListener("click", function () { load(page === 1); });
    load(true);
  }

  function setupNavigation() {
    var nav = document.querySelector(".concert-nav");
    var header = document.querySelector(".site-header");
    var toggle = header.querySelector(".nav-toggle");
    var links = Array.from(nav.querySelectorAll('a:not([href="#top"])'));
    var sections = links.map(function (link) { return document.querySelector(link.hash); });
    var active;
    var offset;
    var tabs = document.querySelector(".concert-tabs");
    var lastY = window.scrollY;
    var canCollapse = false;

    var holding = 0;
    var reading = false; // 訪客自己捲動過才收起段落列；跳到錨點或內容載入造成的位移不算。

    // 主選單一直都在；往下讀時只收起段落列，上捲或跳到段落時回來。錨點一律預留兩列高度，短距離抖動不切換。
    function hold() {
      reading = false;
      window.clearTimeout(holding);
      holding = window.setTimeout(function () { holding = 0; lastY = window.scrollY; }, 1200);
      document.body.classList.remove("concert-bar-folded");
    }
    document.addEventListener("click", function (event) {
      if (event.target.closest('a[href^="#"]')) hold();
    });
    ["wheel", "touchmove", "keydown"].forEach(function (type) {
      window.addEventListener(type, function (event) {
        if (type !== "keydown" || /^(ArrowDown|PageDown|End| )$/.test(event.key)) reading = true;
      }, { passive: true });
    });
    function onScroll() {
      var y = Math.max(0, window.scrollY);
      if (holding) lastY = y;
      if (canCollapse && Math.abs(y - lastY) >= 12) {
        var hide = reading && y > lastY && sections[0].getBoundingClientRect().top <= offset && !nav.contains(document.activeElement);
        document.body.classList.toggle("concert-bar-folded", hide);
        lastY = y;
      }
      update();
    }
    function update() {
      var current;
      sections.forEach(function (section, i) {
        if (section.getBoundingClientRect().top <= offset + 16) current = links[i];
      });
      if (active === current) return;
      if (active) active.removeAttribute("aria-current");
      active = current;
      if (active) active.setAttribute("aria-current", "location");
    }

    // 以實際列高留出錨點和鍵盤焦點的空間。文字放大或段落連結換行時，只固定主選單。
    // 文字放大後段落列不再固定，改把同一組連結放進一直都在的主選單最前面。
    var menuList = header.querySelector(".site-nav ul");
    var pageItems = [document.createElement("li")].concat(links.map(function (link) {
      var li = document.createElement("li");
      var copy = document.createElement("a");
      copy.href = link.hash;
      copy.textContent = link.getAttribute("aria-label") || link.textContent.trim();
      li.append(copy);
      return li;
    }));
    pageItems[0].textContent = "這一頁";
    pageItems[0].className = "concert-menu-title";
    pageItems[pageItems.length - 1].classList.add("concert-menu-last");
    pageItems.forEach(function (li) { li.classList.add("concert-menu-item"); li.hidden = true; });
    menuList.prepend.apply(menuList, pageItems);

    function measure() {
      var height = header.offsetHeight;
      document.body.style.setProperty("--header-height", height + "px");
      nav.classList.toggle("is-static", height > 68 || nav.firstElementChild.offsetHeight > 48);
      // 只放進摺疊選單；桌面橫向導覽列放不下這些項目。
      var folded = getComputedStyle(toggle).display !== "none";
      pageItems.forEach(function (li) { li.hidden = !(folded && nav.classList.contains("is-static")); });
      offset = getComputedStyle(header).position === "sticky" ? height : 0;
      var sticky = getComputedStyle(nav).position === "sticky";
      canCollapse = sticky && offset > 0 && window.innerWidth < 600;
      if (!canCollapse) document.body.classList.remove("concert-bar-folded");
      if (sticky) offset += nav.offsetHeight;
      document.body.style.setProperty("--tabs-height", tabs.offsetHeight + "px");
      document.body.style.setProperty("--nav-offset", offset + "px");
      update();
    }
    hold();
    nav.addEventListener("focusin", function () {
      document.body.classList.remove("concert-bar-folded");
    });
    document.querySelector("main").addEventListener("focusin", function (event) {
      var target = event.target;
      if (nav.contains(target) || target.closest("dialog") || !target.matches(":focus-visible")) return;
      if (target.getBoundingClientRect().top < offset) target.scrollIntoView({ block: "start", behavior: "instant" });
    });
    header.addEventListener("focusout", function (event) {
      if (event.relatedTarget && !header.contains(event.relatedTarget) && toggle.getAttribute("aria-expanded") === "true") toggle.click();
    });
    measure();
    if ("ResizeObserver" in window) {
      var observer = new ResizeObserver(measure);
      observer.observe(header);
      observer.observe(nav);
      observer.observe(tabs);
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", measure);
  }

  // 捲動到區塊時淡入。
  function revealOnScroll() {
    var targets = document.querySelectorAll(".concert-heading");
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
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0 });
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
  setupNavigation();
  setupCast();
  setupCoverDialog();
  setupVideoDialog();
  setupGuestbook();
  scatterAlbumPhotos();
  revealOnScroll();
  setInterval(updateStatus, 60 * 1000);
  document.addEventListener("visibilitychange", function () {
    if (!document.hidden) updateStatus();
  });
})();
