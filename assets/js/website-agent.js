(function () {
  'use strict';

  var configElement = document.getElementById('website-agent-config');
  var dialog = document.getElementById('website-agent-dialog');
  var chat = document.getElementById('website-agent-chat');
  var loading = document.getElementById('website-agent-loading');
  var suggestions = document.getElementById('website-agent-suggestions');
  var sources = document.getElementById('website-agent-sources');
  var clear = document.getElementById('website-agent-clear');
  var loadingText = document.querySelector('[data-agent-loading-text]');
  var help = document.getElementById('website-agent-help');
  var footerBar = document.getElementById('website-agent-footer');
  var retry = document.getElementById('website-agent-retry');
  if (!configElement || !dialog || !chat || !loading || !sources) return;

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

  function setSources(items, retryQuestion) {
    sources.replaceChildren();
    if (!Array.isArray(items) || !items.length) {
      sources.hidden = true;
      return;
    }
    var label = document.createElement('span');
    label.textContent = '相關公開資訊';
    if (retryQuestion) {
      var again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn btn-primary btn-small';
      again.textContent = '重試這個問題';
      again.addEventListener('click', function () {
        setSources([]);
        chat.submitUserMessage({ text: retryQuestion });
      });
      sources.appendChild(again);
    }
    sources.appendChild(label);
    items.forEach(function (source) {
      if (!source || !/^https:\/\//.test(source.url || '')) return;
      var link = document.createElement('a');
      link.href = source.url;
      link.textContent = source.label || '查看來源';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      sources.appendChild(link);
    });
    sources.hidden = sources.childElementCount < 2;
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
    if (suggestions) suggestions.hidden = true;
    if (clear) clear.hidden = false;
    if (!latest || latest.role !== 'user') {
      await signals.onResponse({ error: '請輸入 1 到 500 個字的問題。' });
      return;
    }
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
    try {
      var response = await send(await takeProof());
      var payload = await response.json().catch(function () { return {}; });
      if (response.status === 403 && payload.error === 'challenge_failed') {
        // Expired or already-used proof (e.g. after a server restart): retry once.
        response = await send(await takeProof());
        payload = await response.json().catch(function () { return {}; });
      }
      if (!response.ok) {
        throw new Error(payload.message || '問答暫時無法使用。可以稍後再試，或先看下方的公開資訊。');
      }
      setSources(payload.sources);
      await signals.onResponse({ text: payload.answer || '目前沒有經確認的公開資訊。' });
    } catch (error) {
      var message = error && error.name === 'AbortError'
        ? '查詢時間較久，請稍後再試，或直接查看社團行事曆。'
        : (error.message || '竹韻問答目前暫時無法使用。');
      setSources([
        { label: '加入社團', url: 'https://harmonica.nycu.club/participate/' },
        { label: '社團行事曆', url: 'https://harmonica.nycu.club/#calendar' },
        { label: 'Discord', url: 'https://harmonica.nycu.club/discord/' }
      ], latest.text);
      await signals.onResponse({ error: message });
    } finally {
      window.clearTimeout(timeout);
      prepareProof();
    }
  }

  function configureChat() {
    chat.connect = { handler: ask };
    chat.requestBodyLimits = { maxMessages: 4, totalMessagesMaxCharLength: 1800 };
    chat.chatStyle = { width: '100%', height: '100%', border: '0', borderRadius: '0', fontFamily: 'inherit', backgroundColor: 'var(--surface-2)' };
    chat.textInput = {
      characterLimit: maxQuestionChars,
      placeholder: { text: '輸入問題', style: { color: 'var(--ink-soft)' } },
      styles: {
        container: { width: 'calc(100% - 1.7rem)', border: '1px solid var(--line-strong)', borderRadius: '10px', boxShadow: 'none', backgroundColor: 'var(--surface)' },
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
      // 訊息靠近輸入框排列，相關連結就在最新回答的下方。
      '#chat-view { display: flex; flex-direction: column; } #messages { display: flex; flex: 1 1 0; flex-direction: column; min-height: 0; } #messages > :first-child { margin-top: auto; }';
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
    loading.hidden = true;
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

  function openDialog() {
    if (typeof dialog.showModal === 'function') dialog.showModal();
    else dialog.setAttribute('open', '');
    ensureComponent().then(function () { chat.focusInput(); }).catch(function () {});
  }

  if (retry) retry.addEventListener('click', function () {
    loadingText.textContent = '正在載入問答介面…';
    help.hidden = true;
    ensureComponent().then(function () {
      if (suggestions) suggestions.hidden = false;
      if (footerBar) footerBar.hidden = false;
      chat.focusInput();
    }).catch(function () {});
  });

  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) dialog.close();
  });

  if (suggestions) {
    suggestions.addEventListener('click', function (event) {
      var button = event.target.closest('[data-agent-question]');
      if (!button) return;
      ensureComponent().then(function () {
        chat.submitUserMessage({ text: button.getAttribute('data-agent-question') || '' });
      }).catch(function () {});
    });
  }

  if (clear) {
    clear.addEventListener('click', function () {
      if (typeof chat.clearMessages === 'function') chat.clearMessages();
      setSources([]);
      clear.hidden = true;
      if (suggestions) suggestions.hidden = false;
      if (typeof chat.focusInput === 'function') chat.focusInput();
    });
  }
})();
