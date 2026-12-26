// 即時載入竹梅活動觀測站的竹韻最新貼文 API；靜態 HTML 永遠保留為失敗時的備援。
(function (global) {
  'use strict';

  var API_URL = 'https://chumei.observe.tw/api/org/465.json';
  var OBSERVE_ASSET_PREFIX = 'https://chumei.observe.tw/assets/';
  var SOURCE_URL = 'https://chumei.observe.tw/org/465/';
  var SOURCE_ID = 465;
  var YEAR_MS = 365 * 24 * 60 * 60 * 1000;
  var MAX_TITLE_LENGTH = 140;
  var MAX_RESPONSE_BYTES = 1024 * 1024;
  var ITEM_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
  var PUNCTUATION = { ',': '，', ':': '：', ';': '；', '!': '！', '?': '？', '|': '｜', '~': '～' };
  var CJK_LEFT = /([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff）】」』》〉])([,;:!?|~])/g;
  var CJK_RIGHT = /([,;:!?|~])([\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff（【「『《〈])/g;

  function normalizeDisplayText(value) {
    return String(value == null ? '' : value)
      .replace(/\s+/g, ' ')
      .trim()
      .replace(CJK_LEFT, function (_match, left, mark) { return left + PUNCTUATION[mark]; })
      .replace(CJK_RIGHT, function (_match, mark, right) { return PUNCTUATION[mark] + right; });
  }

  function compactText(value, maxLength, truncate) {
    var text = normalizeDisplayText(value);
    if (!text || /[<>]/.test(text)) return '';
    if (text.length <= maxLength) return text;
    if (!truncate) return '';
    return text.slice(0, maxLength - 1).trimEnd() + '…';
  }

  function validHttpsUrl(value) {
    try {
      var url = new URL(String(value || ''));
      if (url.protocol !== 'https:' || url.username || url.password || /\s/.test(String(value))) return '';
      return url.href;
    } catch (_error) {
      return '';
    }
  }

  function parseTimestamp(value, label) {
    if (typeof value !== 'string' || !/[T]/.test(value)) throw new Error(label + ' 格式錯誤');
    var date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error(label + ' 格式錯誤');
    return date;
  }

  function formatTaipei(value) {
    var date = value instanceof Date ? value : parseTimestamp(value, 'timestamp');
    var parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Taipei',
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(date);
    var values = {};
    parts.forEach(function (part) { values[part.type] = part.value; });
    return values.year + '/' + values.month + '/' + values.day + ' ' + values.hour + ':' + values.minute;
  }

  function utf8ByteLength(value) {
    var text = String(value);
    if (typeof global.TextEncoder === 'function') return new global.TextEncoder().encode(text).byteLength;
    var bytes = 0;
    for (var index = 0; index < text.length; index += 1) {
      var code = text.charCodeAt(index);
      if (code <= 0x7f) bytes += 1;
      else if (code <= 0x7ff) bytes += 2;
      else if (code >= 0xd800 && code <= 0xdbff && index + 1 < text.length &&
               text.charCodeAt(index + 1) >= 0xdc00 && text.charCodeAt(index + 1) <= 0xdfff) {
        bytes += 4;
        index += 1;
      } else bytes += 3;
    }
    return bytes;
  }

  // 竹梅的單位名稱可能調整顯示寫法，所以只認編號與頁面網址。
  function validateSource(source) {
    if (!source || typeof source !== 'object' ||
        source.id !== SOURCE_ID || source.pageUrl !== SOURCE_URL) {
      throw new Error('來源 metadata 不符合竹韻來源');
    }
    return { id: SOURCE_ID, pageUrl: SOURCE_URL };
  }

  // 只接受觀測站自己快取的圖片;平台原始 CDN 網址會過期,也會把訪客請求送去第三方。
  function normalizeImage(value) {
    if (!value || typeof value !== 'object') return null;
    var url = validHttpsUrl(value.url);
    if (!url || url.indexOf(OBSERVE_ASSET_PREFIX) !== 0) return null;
    var width = Number(value.width);
    var height = Number(value.height);
    var image = { url: url };
    if (Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0) {
      image.width = width;
      image.height = height;
    }
    return image;
  }

  function normalizeItem(row) {
    if (!row || typeof row !== 'object') return null;
    var id = String(row.id || '').trim();
    var title = compactText(row.title, MAX_TITLE_LENGTH, true);
    var platform = compactText(row.platform, 40, false);
    var url = validHttpsUrl(row.url);
    var published;
    try { published = parseTimestamp(row.publishedAt, 'publishedAt'); } catch (_error) { return null; }
    if (!ITEM_ID_RE.test(id) || !title || !platform || !url) return null;
    return {
      id: id,
      title: title,
      url: url,
      platform: platform,
      image: normalizeImage(row.image),
      publishedAt: row.publishedAt,
      postedAtLocal: formatTaipei(published)
    };
  }

  function normalizePayload(payload, now = Date.now()) {
    if (!payload || typeof payload !== 'object' || payload.schemaVersion !== 1) {
      throw new Error('API schemaVersion 不是 1');
    }
    var source = validateSource(payload.org);
    parseTimestamp(payload.generatedAt, 'generatedAt');
    if (!Array.isArray(payload.items)) throw new Error('API 缺少 items');
    var items = [];
    var seenIds = new Set();
    var seenUrls = new Set();
    payload.items.forEach(function (row) {
      var item = normalizeItem(row);
      if (!item || Date.parse(item.publishedAt) < now - YEAR_MS ||
          !item.image || seenIds.has(item.id) || seenUrls.has(item.url)) return;
      items.push(item);
      seenIds.add(item.id);
      seenUrls.add(item.url);
    });
    if (!items.length) {
      var empty = new Error('API 沒有安全的竹韻動態');
      empty.reason = payload.items.length ? 'invalid' : 'empty';
      throw empty;
    }
    return { generatedAt: payload.generatedAt, source: source, items: items };
  }

  // 卡片標題略過開頭的招呼語與表情符號；完整標題仍在 aria-label。
  // 規則要和 layouts/partials/observe-update-preview.html 一致。
  function shortTitle(title) {
    var text = title.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '').replace(/^各位[^，！～]{0,16}[，！～]\s*/, '');
    return text || title;
  }

  function createUpdatePreview(doc, item) {
    var preview = doc.createElement('li');
    var link = doc.createElement('a');
    link.className = 'observe-update-media';
    link.setAttribute('href', item.url);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer');
    link.setAttribute('aria-label', item.title);
    var picture = doc.createElement('img');
    picture.setAttribute('src', item.image.url);
    picture.setAttribute('alt', '');
    picture.setAttribute('loading', 'lazy');
    picture.setAttribute('decoding', 'async');
    picture.setAttribute('referrerpolicy', 'no-referrer');
    if (item.image.width) {
      picture.setAttribute('width', String(item.image.width));
      picture.setAttribute('height', String(item.image.height));
    }
    var caption = doc.createElement('span');
    caption.className = 'observe-update-caption';
    var title = doc.createElement('span');
    title.className = 'observe-update-title';
    title.textContent = shortTitle(item.title);
    var date = doc.createElement('span');
    date.className = 'observe-update-date';
    date.textContent = item.postedAtLocal.slice(0, 10);
    caption.append(date, title);
    link.append(picture, caption);
    preview.append(link);
    return preview;
  }

  // 判斷的是畫面上這批資料的產生時間，社團多久沒發文不影響同步狀態。
  function updateHeading(doc, status, now) {
    var title = doc.getElementById('updates-title');
    var stale = Date.parse(status.dataset.snapshotAt) < now - 30 * 24 * 60 * 60 * 1000;
    if (title) title.textContent = stale ? '歷史動態' : '近期動態';
    return stale;
  }

  function renderUpdates(doc, grid, status, normalized, now = Date.now()) {
    var rows = Array.from(grid.children);
    var previews = rows.map(function () { return []; });
    // 首頁只放最新幾則，其餘在「全部動態」。
    normalized.items.slice(0, Number(grid.dataset.limit) || undefined).forEach(function (item, index) {
      previews[index % rows.length].push(createUpdatePreview(doc, item));
    });
    rows.forEach(function (row, index) {
      row.replaceChildren.apply(row, previews[index]);
    });
    grid.dataset.observeMode = 'live';
    status.dataset.snapshotAt = normalized.generatedAt;
    var label = updateHeading(doc, status, now) ? '已讀取歷史動態' : '已讀取最新動態';
    setStatus(status, 'live', label + '（' + formatTaipei(normalized.generatedAt) + ' 更新）・' + SOURCE_NOTE);
  }

  var SOURCE_NOTE = '資料來自竹梅活動觀測站，內容以原始貼文為準';

  // 狀態列分成 loading / live / fallback 三種；訪客永遠看得到目前畫面是哪一份資料。
  function setStatus(status, mode, text) {
    status.dataset.observeMode = mode;
    var retry = typeof status.querySelector === 'function' ? status.querySelector('[data-observe-retry]') : null;
    if (retry) retry.hidden = mode !== 'fallback';
    var target = typeof status.querySelector === 'function' ? status.querySelector('[data-status-text]') : null;
    (target || status).textContent = text;
  }

  function fallbackText(status, reason) {
    var snapshot = status.dataset.snapshotAt;
    var time = snapshot && formatTaipei(snapshot).slice(0, 10);
    var shown = time ? '先顯示 ' + time + ' 同步的動態' : '先顯示網站內建的動態';
    if (reason === 'empty') return '目前沒有新貼文，' + shown;
    return '暫時抓不到最新貼文，' + shown;
  }

  async function refreshObserveUpdates(options) {
    options = options || {};
    var doc = options.document || global.document;
    if (!doc) return false;
    var grid = options.grid || doc.getElementById('observe-updates-grid');
    var status = options.status || doc.getElementById('observe-updates-status');
    if (!grid || !status) return false;
    updateHeading(doc, status, options.now ?? Date.now());
    var fetchImpl = options.fetchImpl || global.fetch;
    var AbortControllerImpl = options.AbortControllerImpl || global.AbortController;
    if (typeof fetchImpl !== 'function' || typeof AbortControllerImpl !== 'function') return false;
    var setTimer = options.setTimeoutImpl || global.setTimeout;
    var clearTimer = options.clearTimeoutImpl || global.clearTimeout;
    var controller = new AbortControllerImpl();
    var timer = setTimer(function () { controller.abort(); }, options.timeoutMs || 8000);
    setStatus(status, 'loading', '正在讀取最新動態…');
    try {
      var response = await fetchImpl(API_URL, {
        method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-cache',
        headers: { Accept: 'application/json' }, signal: controller.signal
      });
      if (!response.ok) throw new Error('API HTTP ' + response.status);
      var length = Number(response.headers && response.headers.get && response.headers.get('content-length'));
      if (Number.isFinite(length) && length > MAX_RESPONSE_BYTES) throw new Error('API 回應過大');
      var raw = await response.text();
      if (utf8ByteLength(raw) > MAX_RESPONSE_BYTES) throw new Error('API 回應過大');
      var normalized = normalizePayload(JSON.parse(raw), options.now);
      renderUpdates(doc, grid, status, normalized, options.now);
      return true;
    } catch (error) {
      grid.dataset.observeMode = 'fallback';
      setStatus(status, 'fallback', fallbackText(status, error && error.reason));
      // 沒有新貼文不是故障：不用警示色，也不請人重試。
      status.dataset.observeReason = (error && error.reason) || 'failed';
      return false;
    } finally {
      clearTimer(timer);
    }
  }

  var api = {
    normalizeDisplayText: normalizeDisplayText,
    normalizePayload: normalizePayload,
    renderUpdates: renderUpdates,
    refreshObserveUpdates: refreshObserveUpdates
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.ObserveUpdates = api;
  if (global.document) {
    var start = function () {
      refreshObserveUpdates();
      var retry = global.document.querySelector('[data-observe-retry]');
      if (retry) retry.addEventListener('click', function () { refreshObserveUpdates(); });
    };
    if (global.document.readyState === 'loading') global.document.addEventListener('DOMContentLoaded', start);
    else start();
  }
})(typeof window !== 'undefined' ? window : globalThis);
