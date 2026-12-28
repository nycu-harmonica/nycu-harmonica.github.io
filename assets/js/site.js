// 手機選單 + 相簿 lightbox(無相依套件)
(function () {
  // 文字放大後，固定列會吃掉大半個畫面：依「一屏放得下幾行字」調整版面，不只看像素寬度。
  function fit() {
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    document.documentElement.classList.toggle('is-narrow', window.innerWidth < 17 * rem);
    document.documentElement.classList.toggle('is-tight', window.innerWidth < 17 * rem || window.innerHeight < 27 * rem);
  }
  fit();
  window.addEventListener('resize', fit);
  // 瀏覽器只改文字大小時不會觸發 resize，改看頁面高度有沒有變。
  if ('ResizeObserver' in window) new ResizeObserver(fit).observe(document.documentElement);
  // 直接開啟帶錨點的網址時立刻就位；平滑捲動只用在之後的點擊。
  window.addEventListener('load', function () {
    window.setTimeout(function () { document.documentElement.classList.add('is-ready'); }, 300);
  });

  // 標題、按鈕這類短字句只在詞和詞之間換行，不把「賽寒訓」「表單」拆成兩半。
  // 斷詞器會把專有名詞切成單字，所以單字併回前一個詞；不支援的瀏覽器維持原本的換行。
  var PHRASED = '.agenda h3, .agenda-months b, .donate-milestones p, .agenda-body p span, .btn, .hero h1, .hero-subtitle, .page-hero h1, .page-lede, .donate-card li, .donate-card > p, .join-path h2, .join-path dd, .section-head h2, .about-page h3, .more-link, .embed-failed p, .join-path-note, .join-path li, .donate-inline summary span, .data-status a, .chronology-source, .chronology-event-statement';
  function phrase(root) {
    if (!('Segmenter' in Intl) || !window.CSS || !CSS.supports('word-break', 'keep-all')) return;
    var segmenter = new Intl.Segmenter('zh-Hant', { granularity: 'word' });
    var cjk = /^[\u4e00-\u9fff]+$/;
    root.querySelectorAll(PHRASED).forEach(function (el) {
      if (el.classList.contains('is-phrased')) return;
      // 較長的段落照一般規則換行，行尾才不會參差。
      if (el.tagName === 'P' && el.textContent.trim().length > 40) return;
      el.classList.add('is-phrased');
      var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      var nodes = [];
      while (walker.nextNode()) if (/[\u4e00-\u9fff]{3}/.test(walker.currentNode.data)) nodes.push(walker.currentNode);
      nodes.forEach(function (node) {
        var words = [];
        // 「2026 年」這類數字和單位不分開。
        node.data = node.data.replace(/(\d) (?=[年月日])/g, '$1\u00a0');
        Array.from(segmenter.segment(node.data)).forEach(function (part) {
          var word = part.segment;
          var last = words[words.length - 1];
          if (last && cjk.test(word) && cjk.test(last) && (word.length === 1 && last.length < 6 || last.length === 1)) words[words.length - 1] += word;
          else words.push(word);
        });
        // 場地名稱不拆開。
        words = words.reduce(function (all, word) {
          var last = all[all.length - 1];
          if (/^(活動|演藝)$/.test(last) && /^(中心|廳)/.test(word)) all[all.length - 1] += word;
          else all.push(word);
          return all;
        }, []);
        var out = document.createDocumentFragment();
        words.forEach(function (word, index) {
          if (index && cjk.test(word) && /[\u4e00-\u9fff、，。；：！？）》」]$/.test(words[index - 1])) out.append(document.createElement('wbr'));
          out.append(word);
        });
        // 直接放在 flex／grid 裡的文字包成一個項目，換行點才不會把它拆成好幾格。
        if (/flex|grid/.test(getComputedStyle(node.parentNode).display)) {
          var holder = document.createElement('span');
          holder.append(out);
          out = holder;
        }
        node.replaceWith(out);
      });
    });
  }
  phrase(document);
  document.addEventListener('chronology:render', function () { phrase(document); });

  var toggle = document.getElementById('nav-toggle');
  var nav = document.getElementById('site-nav');
  if (toggle && nav) {
    function setNavOpen(open, returnFocus) {
      nav.classList.toggle('open', open);
      toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      toggle.setAttribute('aria-label', open ? '關閉選單' : '開啟選單');
      if (returnFocus) toggle.focus();
    }

    function closeFromKeyboard(returnFocus) {
      setNavOpen(false, returnFocus);
      // 立即結束收合動畫，避免快速反向按 Tab 時再次進入即將隱藏的選單。
      nav.getAnimations().forEach(function (animation) { animation.finish(); });
    }

    // 只有 Tab 移焦才主動收合；滑鼠點到遮罩時仍由 click 阻止底下的連結。
    var tabbing = false;
    function checkTabFocus() {
      if (!tabbing) return;
      tabbing = false;
      if (nav.classList.contains('open') && document.activeElement !== toggle && !nav.contains(document.activeElement)) {
        closeFromKeyboard(false);
      }
    }
    document.addEventListener('focusin', checkTabFocus);

    toggle.addEventListener('click', function () {
      setNavOpen(!nav.classList.contains('open'), false);
    });

    document.addEventListener('keydown', function (event) {
      if (!nav.classList.contains('open')) return;
      if (event.key === 'Escape') {
        closeFromKeyboard(true);
      } else if (event.key === 'Tab') {
        tabbing = true;
        // 焦點移到瀏覽器工具列時，頁面不一定會收到 focusin。
        requestAnimationFrame(checkTabFocus);
      }
    });

    // 點選單外的遮罩，或點到同頁錨點，都收起選單。
    document.addEventListener('click', function (event) {
      if (!nav.classList.contains('open') || toggle.contains(event.target)) return;
      if (!nav.contains(event.target)) { event.preventDefault(); setNavOpen(false, false); }
      else if (event.target.closest('a, button')) setNavOpen(false, false);
    });

    // 視窗變寬或文字變小、改回橫向選單時，選單鈕會消失，一併收起選單。
    if ('ResizeObserver' in window) new ResizeObserver(function () {
      if (!toggle.offsetWidth && nav.classList.contains('open')) setNavOpen(false, false);
    }).observe(toggle);
  }

  // 選單裡指向本頁區塊的項目，捲到該區塊時改標示它。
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

  // 展開行事曆或表單時，內容常落在畫面下緣之外：捲到展開鈕貼近頁首，載入提示一定看得到。
  document.querySelectorAll('[data-agenda-full], [data-donate-inline]').forEach(function (fold) {
    fold.querySelector('summary').addEventListener('click', function () {
      if (fold.open) return;
      window.setTimeout(function () {
        var button = fold.querySelector('summary');
        var content = button.nextElementSibling;
        var top = content.getBoundingClientRect().top;
        // 另一區收合時按鈕可能被往上帶出畫面，所以按鈕也要還在頁首下方才不必捲。
        var header = document.querySelector('.site-header').offsetHeight;
        // 內容露出這麼多就看得到載入提示，不必再捲。
        var room = Math.min(240, window.innerHeight * 0.4);
        if (!fold.open || (button.getBoundingClientRect().top >= header && top < window.innerHeight - room)) return;
        var how = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
        // 按鈕被帶出畫面才捲回按鈕；否則只捲到內容剛好露出來，上面正在看的清單還留在畫面上。
        if (button.getBoundingClientRect().top < header) button.scrollIntoView({ block: 'start', behavior: how });
        else window.scrollBy({ top: top - window.innerHeight + room, behavior: how });
      }, 0);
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
    var started = performance.now();

    // 內容畫出來之前先讓說明留在畫面上，不讓空白的框閃過去。
    function reveal() {
      shown = true;
      window.clearTimeout(slowTimer);
      // 提示和內容交疊淡換，中間不出現空框。
      embed.classList.remove('is-waiting');
      embed.classList.add('is-shown');
      window.setTimeout(function () { if (shown) loadingBox.hidden = true; }, 400);
    }
    function fail() {
      window.clearTimeout(slowTimer);
      embed.classList.remove('is-waiting');
      embed.classList.add('is-failed');
    }
    function watch() {
      var current = attempt;
      started = performance.now();
      if (!shown) slowTimer = window.setTimeout(function () {
        loading.textContent = '載入時間比較久，也可以用上方的連結直接開啟';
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
      // 外框載入花多久，內容大約也要那麼久：網路慢時多等一會，提示不會先消失、留下空白框。
      var wait = Math.min(4000, Math.max(900, (performance.now() - started) * 1.4));
      window.setTimeout(function () { if (current === attempt && !embed.classList.contains('is-failed')) reveal(); }, wait);
    });
    if (retry) retry.addEventListener('click', function () {
      attempt += 1;
      shown = false;
      embed.classList.remove('is-failed', 'is-shown');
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
