// 手機選單 + 相簿 lightbox(無相依套件)
(function () {
  var toggle = document.getElementById('nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    var desktopMedia = window.matchMedia('(min-width: 1080px)');

    function setNavOpen(open, returnFocus) {
      nav.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '關閉選單' : '開啟選單');
      if (returnFocus) toggle.focus();
    }

    toggle.addEventListener('click', function () {
      setNavOpen(!nav.classList.contains('open'), false);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !desktopMedia.matches && nav.classList.contains('open')) {
        setNavOpen(false, true);
      }
    });

    // 點選單外的遮罩，或點到同頁錨點，都收起選單。
    document.addEventListener('click', function (event) {
      if (!nav.classList.contains('open') || toggle.contains(event.target)) return;
      if (!nav.contains(event.target)) { event.preventDefault(); setNavOpen(false, false); }
      else if (event.target.closest('a, button')) setNavOpen(false, false);
    });

    function resetNavOnDesktop(event) {
      if (event.matches) setNavOpen(false, false);
    }

    desktopMedia.addEventListener('change', resetNavOnDesktop);
  }

  // 選單裡指向本頁區塊的項目（行事曆、聯絡與邀演），捲到該區塊時改標示它。
  var pageLink = nav && nav.querySelector('a[aria-current="page"]');
  var sections = [];
  if (nav && pageLink) nav.querySelectorAll('a[href*="#"]').forEach(function (link) {
    var url = new URL(link.href);
    var section = url.pathname === location.pathname && document.getElementById(url.hash.slice(1));
    if (section) sections.push({ link: link, section: section });
  });
  if (sections.length) {
    var markSection = function () {
      var current = pageLink;
      sections.forEach(function (item) {
        var bounds = item.section.getBoundingClientRect();
        if (bounds.top <= 160 && bounds.bottom > 160) current = item.link;
      });
      [pageLink].concat(sections.map(function (item) { return item.link; })).forEach(function (link) {
        if (link !== current) link.removeAttribute('aria-current');
        else link.setAttribute('aria-current', link === pageLink ? 'page' : 'location');
      });
    };
    window.addEventListener('scroll', markSection, { passive: true });
    markSection();
  }

  document.querySelectorAll('[data-copy-email]').forEach(function (button) {
    if (!navigator.clipboard || !navigator.clipboard.writeText) return;
    var status = button.closest('.donate-contact').querySelector('[role="status"]');
    button.hidden = false;
    button.addEventListener('click', async function () {
      status.textContent = '';
      try {
        await navigator.clipboard.writeText(button.dataset.copyEmail);
        button.classList.add('is-copied');
        button.querySelector('[data-copy-label]').textContent = '已複製信箱';
        status.classList.add('sr-only');
        status.textContent = '已複製信箱';
        window.setTimeout(function () {
          button.classList.remove('is-copied');
          button.querySelector('[data-copy-label]').textContent = '複製信箱';
        }, 4000);
      } catch {
        button.classList.remove('is-copied');
        status.classList.remove('sr-only');
        status.textContent = '複製失敗，請手動選取上方的信箱。';
      }
    });
  });

  // Google 日曆與表單嵌入：跨網域 iframe 無法得知內容是否成功，所以另外確認連不連得上 Google。
  // 兩個 Google 網域都連不上才收起 iframe，換成可以操作的說明；只有其中一個被擋時內容照常顯示。
  document.querySelectorAll('[data-embed]').forEach(function (embed) {
    var frame = embed.querySelector('iframe');
    var loading = embed.querySelector('[data-embed-loading]');
    var retry = embed.querySelector('[data-embed-retry]');
    if (!frame || !loading || !window.fetch) return;
    var loadingBox = loading.parentElement;
    var loadingText = loading.textContent;
    var slowTimer;
    var attempt = 0; // 按一次「重新載入」加一，舊的計時與確認結果就不再算數
    var shown = false;

    // 內容畫出來之前先讓說明留在畫面上，不讓空白的框閃過去。
    function reveal() {
      shown = true;
      window.clearTimeout(slowTimer);
      loadingBox.hidden = true;
      embed.classList.remove('is-waiting');
    }
    function fail() {
      window.clearTimeout(slowTimer);
      embed.classList.remove('is-waiting');
      embed.classList.add('is-failed');
    }
    function watch() {
      var current = attempt;
      if (!shown) slowTimer = window.setTimeout(function () {
        loading.textContent = '載入時間比較久，也可以用旁邊的連結直接開啟';
        embed.classList.remove('is-waiting');
      }, 4500);
      Promise.all(['https://www.google.com/generate_204', 'https://www.gstatic.com/generate_204'].map(function (url) {
        return window.fetch(url, { mode: 'no-cors', cache: 'no-store', credentials: 'omit' })
          .then(function () { return true; }, function () { return false; });
      })).then(function (reached) {
        if (current === attempt && !reached[0] && !reached[1]) fail();
      });
    }

    embed.classList.add('is-waiting');
    // Google 的外框載入後，內容還要再一下子才畫出來。
    frame.addEventListener('load', function () {
      var current = attempt;
      window.setTimeout(function () { if (current === attempt && !embed.classList.contains('is-failed')) reveal(); }, 900);
    });
    if (retry) retry.addEventListener('click', function () {
      attempt += 1;
      shown = false;
      embed.classList.remove('is-failed');
      embed.classList.add('is-waiting');
      loadingBox.hidden = false;
      loading.textContent = loadingText;
      frame.src = frame.src;
      watch();
    });

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        if (entries.some(function (entry) { return entry.isIntersecting; })) {
          observer.disconnect();
          watch();
        }
      }, { rootMargin: '200px' });
      observer.observe(embed);
    } else watch();
  });

  // 編年史跳年代：直接到位，不一路捲過幾十筆紀錄。
  document.addEventListener('click', function (event) {
    if (!event.target.closest('[data-chronology-decades] a')) return;
    var root = document.documentElement;
    root.style.scrollBehavior = 'auto';
    window.setTimeout(function () { root.style.scrollBehavior = ''; }, 200);
  });

  // 編年史：捲動時標示目前所在的年代。年代列會隨即時資料重畫，所以每次都重新查詢。
  if (document.querySelector('[data-chronology-decades]')) {
    var decadeFrame = 0;
    function markDecade() {
      decadeFrame = 0;
      var nav = document.querySelector('[data-chronology-decades]');
      var current = null;
      document.querySelectorAll('.chronology-decade').forEach(function (section) {
        if (!current || section.getBoundingClientRect().top <= 160) current = section;
      });
      nav.querySelectorAll('a').forEach(function (link) {
        var active = current && link.getAttribute('href') === '#' + current.id;
        if (active && !link.hasAttribute('aria-current')) {
          link.setAttribute('aria-current', 'true');
          nav.scrollLeft = link.offsetLeft - nav.clientWidth / 2 + link.clientWidth / 2;
        } else if (!active) link.removeAttribute('aria-current');
      });
    }
    markDecade();
    window.addEventListener('scroll', function () {
      if (!decadeFrame) decadeFrame = window.requestAnimationFrame(markDecade);
    }, { passive: true });
  }

  // 限時區塊:過期(data-expires)就隱藏,不必等網站重新建置
  document.querySelectorAll('[data-expires]').forEach(function (el) {
    var expires = Date.parse(el.dataset.expires || '');
    if (!Number.isFinite(expires)) return;

    function hideWhenExpired() {
      var remaining = expires - Date.now();
      if (remaining <= 0) el.hidden = true;
      else window.setTimeout(hideWhenExpired, Math.min(remaining, 2147483647));
    }

    hideWhenExpired();
  });

  // 臨時公告 popup:過期就不顯示。重整或從站外進來都會再跳;
  // 只有「這次瀏覽已點掉 + 站內連結換頁」才不重複打擾。
  var announce = document.getElementById('announcement');
  if (announce && typeof announce.showModal === 'function') {
    var announceKey = 'announcement-dismissed:' + (announce.dataset.id || '');
    var announceExpires = Date.parse(announce.dataset.expires || '');
    var announceDismissed = false;
    try { announceDismissed = sessionStorage.getItem(announceKey) === '1'; } catch (e) {}
    var navEntry = (performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || null;
    var internalNav = navEntry && (navEntry.type === 'back_forward' ||
      (navEntry.type === 'navigate' && document.referrer.indexOf(location.origin + '/') === 0));
    if (!(announceDismissed && internalNav) && !(announceExpires && Date.now() >= announceExpires)) {
      announce.showModal();
    }
    announce.addEventListener('close', function () {
      try { sessionStorage.setItem(announceKey, '1'); } catch (e) {}
    });
    announce.addEventListener('click', function (e) {
      if (e.target === announce) announce.close();
    });
    var announceClose = document.getElementById('announcement-close');
    if (announceClose) announceClose.addEventListener('click', function () { announce.close(); });
  }

  var box = document.getElementById('lightbox');
  var img = document.getElementById('lightbox-img');
  if (box && img) {
    document.querySelectorAll('.js-lightbox').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        img.src = a.dataset.full || a.href;
        img.alt = a.getAttribute('aria-label') || '放大照片';
        box.showModal();
      });
    });
    box.addEventListener('click', function (e) {
      if (e.target === box) box.close();
    });
    var close = document.getElementById('lightbox-close');
    if (close) close.addEventListener('click', function () { box.close(); });
    box.addEventListener('close', function () {
      img.src = '';
      img.alt = '';
    });
  }
})();
