(function () {
  'use strict';

  var configElement = document.getElementById('website-agent-config');
  var dialog = document.getElementById('website-agent-dialog');
  var chat = document.getElementById('website-agent-chat');
  var loading = document.getElementById('website-agent-loading');
  var suggestions = document.getElementById('website-agent-suggestions');
  var progress = document.getElementById('website-agent-progress');
  var sources = null;
  var clear = document.getElementById('website-agent-clear');
  var loadingText = document.querySelector('[data-agent-loading-text]');
  var help = document.getElementById('website-agent-help');
  var footerBar = document.getElementById('website-agent-footer');
  var retry = document.getElementById('website-agent-retry');
  if (!configElement || !dialog || !chat || !loading) return;

  var config;
  try {
    config = JSON.parse(configElement.textContent || '{}');
  } catch (_error) {
    return;
  }
  function endpointAllowed(value) {
    try {
      var url = new URL(value);
      if (url.protocol === 'https:') return true;
      var localPage = ['127.0.0.1', 'localhost'].indexOf(window.location.hostname) !== -1;
      var localEndpoint = ['127.0.0.1', 'localhost'].indexOf(url.hostname) !== -1;
      return localPage && localEndpoint && url.protocol === 'http:';
    } catch (_error) {
      return false;
    }
  }
  if (!endpointAllowed(config.endpoint || '') || !config.componentUrl) {
    return;
  }

  var maxQuestionChars = Number(config.maxQuestionChars) || 500;
  var challengeUrl = new URL('challenge', config.endpoint).href;
  var componentPromise;
  var loadAttempts = 0;
  var proofPromise = null;

  // ALTCHA-compatible proof-of-work: find the number whose SHA-256 with the
  // salt matches the signed challenge. Runs in the background while the
  // visitor types; only questions that reach the AI model need it.
  async function sha256Hex(text) {
    var digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.prototype.map.call(new Uint8Array(digest), function (byte) {
      return byte.toString(16).padStart(2, '0');
    }).join('');
  }

  async function solveChallenge(challenge) {
    var batch = 1000;
    for (var start = 0; start <= challenge.maxnumber; start += batch) {
      var attempts = [];
      for (var n = start; n < start + batch && n <= challenge.maxnumber; n += 1) {
        attempts.push(sha256Hex(challenge.salt + n));
      }
      var hashes = await Promise.all(attempts);
      var found = hashes.indexOf(challenge.challenge);
      if (found !== -1) {
        return btoa(JSON.stringify({
          algorithm: challenge.algorithm,
          challenge: challenge.challenge,
          number: start + found,
          salt: challenge.salt,
          signature: challenge.signature
        }));
      }
    }
    throw new Error('challenge unsolved');
  }

  function prepareProof() {
    if (!window.crypto || !crypto.subtle) return Promise.resolve('');
    proofPromise = fetch(challengeUrl, { mode: 'cors', cache: 'no-store', credentials: 'omit' })
      .then(function (response) {
        if (!response.ok) throw new Error('challenge unavailable');
        return response.json();
      })
      .then(solveChallenge)
      .catch(function () { return ''; });
    return proofPromise;
  }

  function takeProof() {
    var current = proofPromise || prepareProof();
    proofPromise = null;
    return current;
  }

  // 相關連結接在最新回答下方，和對話一起捲動。連結文字一律用 textContent，不解析 HTML。
  function setSources(items, retryQuestion) {
    if (sources) sources.remove();
    sources = null;
    var links = (Array.isArray(items) ? items : []).filter(function (source) {
      return source && /^https:\/\//.test(source.url || '');
    });
    var thread = chat.shadowRoot && chat.shadowRoot.getElementById('messages');
    var tight = document.documentElement.classList.contains('is-tight');
    if (!thread || !links.length) return;
    sources = document.createElement('div');
    sources.id = 'website-agent-sources';
    if (retryQuestion) {
      var again = document.createElement('button');
      again.type = 'button';
      again.textContent = '重試這個問題';
      again.addEventListener('click', function () {
        setSources([]);
        chat.submitUserMessage({ text: retryQuestion });
        if (isPanel()) chat.focusInput();
      });
      sources.appendChild(again);
    }
    links.forEach(function (source) {
      var link = document.createElement('a');
      link.href = source.url;
      link.textContent = source.label || '查看來源';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      sources.appendChild(link);
    });
    thread.appendChild(sources);
    fitStage();
    // 從這一題的開頭讀起，不要一打開就停在長答案的結尾；文字放大、提問佔掉太多畫面時才直接從回答開始。
    var asked = thread.querySelectorAll('.user-message-text');
    var last = asked[asked.length - 1];
    if (tight && last && last.offsetHeight > thread.clientHeight * 0.45) {
      asked = thread.querySelectorAll('.ai-message-text, .error-message-text');
      last = asked[asked.length - 1];
    }
    if (last) thread.scrollTop += last.getBoundingClientRect().top - thread.getBoundingClientRect().top - 8;
  }

  // 視窗跟著對話長高，到上限才捲動：短答案不留大片空白，送出問題時畫面也不會整個跳開。
  var floor = 0;
  function fitStage() {
    var thread = chat.shadowRoot && chat.shadowRoot.getElementById('messages');
    var input = chat.shadowRoot && chat.shadowRoot.getElementById('input');
    if (!thread || !input) return;
    var last = thread.lastElementChild;
    var used = last ? last.getBoundingClientRect().bottom - thread.firstElementChild.getBoundingClientRect().top + 20 : 0;
    // 對話中不縮得比剛打開時小：建議問題收起來的瞬間，標題列和關閉鈕留在原位。
    var height = Math.ceil(Math.max(floor, used + input.getBoundingClientRect().height));
    dialog.style.setProperty('--stage', height + 'px');
    markMore();
  }

  // 下面還有內容時，對話區下緣淡出，看得出可以往下捲。
  function markMore() {
    var thread = chat.shadowRoot && chat.shadowRoot.getElementById('messages');
    if (thread) thread.toggleAttribute('data-more', thread.scrollHeight - thread.clientHeight - thread.scrollTop > 8);
  }

  function holdHeight() {
    var stage = dialog.querySelector('.website-agent-chat-stage');
    if (!suggestions || suggestions.hidden) return;
    if (!suggestions.offsetHeight) { suggestions.hidden = true; return; }
    // 送出問題時就把視窗展到一般回答放得下的高度，回答抵達時標題列與輸入框不再移位。
    var before = stage.offsetHeight + suggestions.offsetHeight;
    var rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    floor = Math.max(before, 21 * rem);
    stage.style.transition = 'none';
    dialog.style.setProperty('--stage', before + 'px');
    suggestions.hidden = true;
    void stage.offsetHeight;
    stage.style.transition = '';
    dialog.style.setProperty('--stage', floor + 'px');
  }

  function watchThread() {
    var thread = chat.shadowRoot && chat.shadowRoot.getElementById('messages');
    if (!thread) { window.requestAnimationFrame(watchThread); return; }
    new MutationObserver(fitStage).observe(thread, { childList: true, subtree: true, characterData: true });
    window.addEventListener('resize', fitStage);
    thread.addEventListener('scroll', markMore, { passive: true });
    if ('ResizeObserver' in window) new ResizeObserver(markMore).observe(thread);
    fitStage();
  }

  function setWaiting(waiting) {
    if (progress) progress.hidden = !waiting;
    // 等回答時先不能清除，避免清掉之後舊回答又冒出來。
    if (clear) clear.disabled = waiting;
  }

  function normaliseMessages(body) {
    var messages = body && Array.isArray(body.messages) ? body.messages : [];
    return messages.slice(-4).map(function (message) {
      return {
        role: message && message.role === 'ai' ? 'assistant' : 'user',
        text: String(message && message.text || '').replace(/\s+/g, ' ').trim().slice(0, maxQuestionChars)
      };
    }).filter(function (message) { return message.text; });
  }

  async function ask(body, signals) {
    var messages = normaliseMessages(body);
    var latest = messages[messages.length - 1];
    holdHeight();
    if (clear) clear.hidden = false;
    if (!latest || latest.role !== 'user') {
      await signals.onResponse({ error: '請輸入 1 到 500 個字的問題。' });
      return;
    }
    setSources([]);
    setWaiting(true);
    var controller = new AbortController();
    signals.stopClicked.listener = function () { controller.abort(); };
    var timeout = window.setTimeout(function () { controller.abort(); }, 60000);
    function send(proof) {
      return fetch(config.endpoint, {
        method: 'POST',
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: latest.text, history: messages.slice(0, -1), altcha: proof }),
        signal: controller.signal
      });
    }
    var showSources = [];
    var retryText = '';
    try {
      var response = await send(await takeProof());
      var payload = await response.json().catch(function () { return {}; });
      if (response.status === 403 && payload.error === 'challenge_failed') {
        // Expired or already-used proof (e.g. after a server restart): retry once.
        response = await send(await takeProof());
        payload = await response.json().catch(function () { return {}; });
      }
      if (!response.ok) {
        throw new Error(payload.message || '問答暫時無法使用。可以稍後再試，或先看下方的頁面。');
      }
      await signals.onResponse({ text: payload.answer || '目前沒有經確認的公開資訊。' });
      showSources = payload.sources;
    } catch (error) {
      var message = error && error.name === 'AbortError'
        ? '查詢時間較久，請稍後再試，或直接看接下來的活動。'
        : (error.message || '竹韻問答目前暫時無法使用。');
      showSources = [
        { label: '加入社團', url: 'https://harmonica.nycu.club/participate/' },
        { label: '接下來的活動', url: 'https://harmonica.nycu.club/#calendar' },
        { label: 'Discord', url: 'https://harmonica.nycu.club/discord/' }
      ];
      retryText = latest.text;
      await signals.onResponse({ error: message });
    } finally {
      setWaiting(false);
      window.clearTimeout(timeout);
      prepareProof();
    }
    // 等回答畫出來再接上連結，順序才會在回答之後。
    window.setTimeout(function () { setSources(showSources, retryText); }, 0);
  }

  function configureChat() {
    chat.connect = { handler: ask };
    chat.requestBodyLimits = { maxMessages: 4, totalMessagesMaxCharLength: 1800 };
    chat.chatStyle = { width: '100%', height: '100%', border: '0', borderRadius: '0', fontFamily: 'inherit', backgroundColor: 'var(--surface-2)' };
    chat.textInput = {
      characterLimit: maxQuestionChars,
      placeholder: { text: document.documentElement.classList.contains('is-tight') ? '提問' : '輸入問題', style: { color: 'var(--ink-soft)' } },
      styles: {
        container: { width: 'calc(100% - 1.7rem)', border: '1px solid var(--ink-faint)', borderRadius: '10px', boxShadow: 'none', backgroundColor: 'var(--surface)' },
        text: { color: 'var(--ink)', padding: '0.65rem 2.75rem 0.65rem 0.8rem', fontSize: '1rem' },
        focus: { border: '1px solid var(--link)', boxShadow: '0 0 0 2px var(--brand-100)' }
      }
    };
    function submitIcon(color) { return { styles: { default: { filter: 'none', color: color, strokeWidth: '1.7' } } }; }
    function submitContainer(color) {
      return { default: { width: '2.25rem', height: '2.25rem', bottom: '0.92rem', borderRadius: '50%', backgroundColor: color, display: 'grid', placeItems: 'center' } };
    }
    chat.submitButtonStyles = {
      submit: { container: submitContainer('var(--amber-400)'), svg: submitIcon('#1c2a2f') },
      disabled: { container: submitContainer('var(--surface-sunk)'), svg: submitIcon('var(--ink-soft)') },
      loading: { container: submitContainer('var(--amber-400)'), svg: { content: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><g fill="#1c2a2f"><circle cx="6" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="18" cy="12" r="2"/></g></svg>', styles: { default: { filter: 'none', width: '1.35rem' } } } },
      stop: { container: submitContainer('var(--amber-400)'), svg: submitIcon('#1c2a2f') },
      tooltip: { text: '送出問題' }
    };
    chat.messageStyles = {
      default: {
        shared: { bubble: { maxWidth: '84%', borderRadius: '10px', fontSize: '1rem', lineHeight: '1.65', overflowWrap: 'anywhere' } },
        user: { bubble: { backgroundColor: 'var(--agent-user)', color: '#ffffff' } },
        ai: { bubble: { backgroundColor: 'var(--surface)', color: 'var(--ink)', border: '1px solid var(--line)' } }
      },
      error: { bubble: { backgroundColor: 'var(--agent-error)', color: 'var(--ink)', border: '1px solid var(--warning)', borderRadius: '10px', padding: '0.65rem 0.8rem', fontSize: '1rem', lineHeight: '1.6', textAlign: 'left' } }
    };
    // 中文字型的標點位置跟著語言走；元件內部不會繼承頁面的 lang。
    chat.auxiliaryStyle = ':host, #container { -webkit-locale: "zh-TW"; }' +
      // 訊息從上方開始排，輸入框固定在底部。
      '#chat-view { display: flex; flex-direction: column; } #messages { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; }' +
      '#messages[data-more]:not(:focus-within) { -webkit-mask-image: linear-gradient(#000 calc(100% - min(2.5rem, 25%)), transparent); mask-image: linear-gradient(#000 calc(100% - min(2.5rem, 25%)), transparent); }' +
      '.deep-chat-loading-message-bubble { box-sizing: border-box; width: max-content !important; padding-left: 3.6rem !important; position: relative; }' +
      '.deep-chat-loading-message-bubble > * { position: absolute; left: 1.6rem; top: 50%; margin: 0 !important; transform: translateY(-50%); }' +
      '.deep-chat-loading-message-bubble::after { content: "正在查找公開資料…"; color: var(--ink-soft); }' +
      '@media (prefers-reduced-motion: reduce) { .deep-chat-loading-message-bubble *, .deep-chat-loading-message-bubble *::before, .deep-chat-loading-message-bubble *::after { animation: none !important; } }' +
      '@container (max-width: 17rem) { .deep-chat-loading-message-bubble { width: auto !important; padding-left: 0.8rem !important; } .deep-chat-loading-message-bubble > * { display: none; } }' +
      '#website-agent-sources { display: flex; flex-wrap: wrap; gap: 0.5rem; padding: 0.35rem 1.1rem 0.75rem; }' +
      '#website-agent-sources :is(a, button) { display: inline-flex; align-items: center; min-height: 44px; padding: 0 1rem; border: 1px solid var(--line-strong); border-radius: 999px; background: var(--surface); color: var(--link); font: inherit; font-size: 0.95rem; font-weight: 700; text-decoration: none; cursor: pointer; box-sizing: border-box; }' +
      '#website-agent-sources button { border-color: var(--amber-400); background: var(--amber-400); color: #1c2a2f; }' +
      '#website-agent-sources :is(a, button):focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }' +
      '@container (max-width: 17rem) { #text-input-container { width: calc(100% - 1rem) !important; margin-block: 0.4rem !important; } #website-agent-sources { gap: 0.3rem; padding: 0.3rem 0.5rem 0.6rem; } #website-agent-sources :is(a, button) { min-height: 44px; padding: 0 0.45rem; font-size: 0.8rem; } #text-input { padding-block: 0.4rem !important; } .input-button { width: 1.6rem !important; height: 1.6rem !important; bottom: 0.72rem !important; } }';
    chat.remarkable = { html: false, breaks: true, linkTarget: '_blank' };
    chat.errorMessages = { displayServiceErrorMessages: true, overrides: { default: '竹韻問答目前暫時無法使用。' } };
    chat.images = false;
    chat.gifs = false;
    chat.camera = false;
    chat.audio = false;
    chat.microphone = false;
    chat.mixedFiles = false;
    chat.dragAndDrop = false;
    chat.speechToText = false;
    chat.textToSpeech = false;
    chat.hidden = false;
    if (suggestions) suggestions.hidden = false;
    if (footerBar) footerBar.hidden = false;
    loading.hidden = true;
    watchThread();
  }

  function ensureComponent() {
    if (!componentPromise) {
      componentPromise = import(config.componentUrl + (loadAttempts ? '?retry=' + loadAttempts : '')).then(function () {
        return customElements.whenDefined('deep-chat');
      }).then(configureChat).then(function () {
        if (!proofPromise) prepareProof();
      }).catch(function () {
        loadAttempts += 1;
        componentPromise = undefined;
        loadingText.textContent = '問答介面沒有載入成功，可能是網路不穩。';
        help.hidden = false;
        if (footerBar) footerBar.hidden = true;
        if (suggestions) suggestions.hidden = true;
        throw new Error('Deep Chat failed to load');
      });
    }
    return componentPromise;
  }

  // 入口在頁首選單與頁尾，不用浮動鈕，避免蓋住內文。
  document.querySelectorAll('[data-agent-entry]').forEach(function (entry) { entry.hidden = false; });
  document.querySelectorAll('[data-agent-open]').forEach(function (button) {
    button.addEventListener('click', openDialog);
  });

  // 寬螢幕上是角落的面板，不蓋住也不鎖住頁面，可以邊看邊問；手機、矮視窗與放大文字時是全頁視窗。
  var wide = window.matchMedia('(min-width: 60em) and (min-height: 37em)');

  var opener = null;
  function isPanel() { return dialog.open && dialog.classList.contains('is-panel'); }

  function openPanel() {
    dialog.classList.remove('is-panel');
    if (!wide.matches || typeof dialog.show !== 'function' || document.documentElement.classList.contains('is-tight')) return false;
    var x = window.scrollX, y = window.scrollY;
    dialog.classList.add('is-panel');
    dialog.show();
    // 較舊的瀏覽器會把演出頁的 body 當成 fixed 的定位基準，面板跑到頁尾；這時改用全頁視窗。
    if (dialog.getBoundingClientRect().bottom <= window.innerHeight) return true;
    dialog.close();
    dialog.classList.remove('is-panel');
    window.scrollTo({ left: x, top: y, behavior: 'instant' });
    return false;
  }

  function openDialog(event) {
    if (dialog.open) {
      if (!chat.hidden) chat.focusInput();
      return;
    }
    // 從手機選單打開時，選單已經收起，關閉視窗後把焦點還給選單鈕；其他入口還給原本的按鈕。
    var trigger = event.currentTarget.closest('.site-nav') && document.getElementById('nav-toggle');
    if (trigger && trigger.offsetParent) {
      // 選單直接收掉，不和升起的視窗疊在一起。
      // 選單自己的遮罩也同時拿掉，兩層遮罩疊在一起會先暗一下再變亮。
      var header = document.querySelector('.site-header');
      header.classList.add('is-instant');
      window.setTimeout(function () { header.classList.remove('is-instant'); }, 300);
    }
    opener = trigger && trigger.offsetParent ? trigger : event.currentTarget;
    if (!openPanel()) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    ensureComponent().then(function () { chat.focusInput(); }).catch(function () {});
  }

  if (retry) retry.addEventListener('click', function () {
    loadingText.textContent = '正在載入問答介面…';
    help.hidden = true;
    ensureComponent().then(function () { chat.focusInput(); }).catch(function () {});
  });

  dialog.addEventListener('click', function (event) {
    if (event.target === dialog && !dialog.classList.contains('is-panel')) dialog.close();
  });
  // 全頁視窗由瀏覽器處理 Escape；角落面板要自己關。
  // 點過建議問題後焦點可能落在 body，所以聽整份文件；焦點在頁面其他地方或正在選字時不關。
  document.addEventListener('keydown', function (event) {
    var active = document.activeElement;
    if (event.key !== 'Escape' || event.isComposing || event.keyCode === 229 || !isPanel() || document.querySelector('dialog:modal')) return;
    if (active !== document.body && !dialog.contains(active)) return;
    dialog.close();
  });
  // 面板開著時頁面可能已經捲走，還焦點時不捲回去。
  dialog.addEventListener('close', function () {
    if (!dialog.open && opener) opener.focus({ preventScroll: true });
  });

  if (suggestions) {
    suggestions.addEventListener('click', function (event) {
      var button = event.target.closest('[data-agent-question]');
      if (!button) return;
      ensureComponent().then(function () {
        holdHeight();
        chat.submitUserMessage({ text: button.getAttribute('data-agent-question') || '' });
        if (isPanel()) chat.focusInput();
      }).catch(function () {});
    });
  }

  if (clear) {
    clear.addEventListener('click', function () {
      if (typeof chat.clearMessages === 'function') chat.clearMessages();
      setSources([]);
      clear.hidden = true;
      if (suggestions) suggestions.hidden = false;
      floor = 0;
      fitStage();
      if (typeof chat.focusInput === 'function') chat.focusInput();
    });
  }
})();
