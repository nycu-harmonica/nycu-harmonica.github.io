'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const observe = require('../assets/js/observe-updates.js');
const NOW = Date.parse('2026-07-16T12:00:00Z');

function refreshUpdates(options) {
  return observe.refreshObserveUpdates({ now: NOW, ...options });
}

class FakeElement {
  constructor(tag) {
    this.tagName = tag;
    this.className = '';
    this.children = [];
    this.dataset = {};
    this.attributes = {};
    this.textContent = '';
  }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = String(value); }
}

class FakeDocument {
  constructor(grid, status) { this.elements = { 'observe-updates-grid': grid, 'observe-updates-status': status }; }
  createElement(tag) { return new FakeElement(tag); }
  getElementById(id) { return this.elements[id] || null; }
}

function item(overrides = {}) {
  return Object.assign({
    id: 'post-1234abcd', title: '社團成果發表~', excerpt: '不可顯示',
    url: 'https://example.com/post/1',
    platform: 'Instagram', publishedAt: '2026-07-16T11:30:00Z',
    image: { url: 'https://chumei.observe.tw/assets/posts/default.jpg' }
  }, overrides);
}

function payload(items = [item()]) {
  return {
    schemaVersion: 1,
    generatedAt: '2026-07-16T11:45:00Z',
    org: { id: 465, name: '交大竹韻口琴社', pageUrl: 'https://chumei.observe.tw/org/465/' },
    items
  };
}

function fixture() {
  const grid = new FakeElement('div');
  const rows = [new FakeElement('ul'), new FakeElement('ul')];
  const fallback = new FakeElement('li');
  rows[0].append(fallback);
  grid.append(...rows);
  const status = new FakeElement('p');
  status.textContent = '上次同步資料';
  return { grid, rows, status, fallback, document: new FakeDocument(grid, status) };
}

function response(value, ok = true, contentLength = '1031') {
  const raw = typeof value === 'string' ? value : JSON.stringify(value);
  return {
    ok,
    status: ok ? 200 : 503,
    headers: { get: () => contentLength },
    text: async () => raw
  };
}

async function testSuccessReplacesFallbackAtomically() {
  const view = fixture();
  const changed = await refreshUpdates({
    document: view.document, grid: view.grid, status: view.status,
    fetchImpl: async () => response(payload([
      item(),
      item({ id: 'second', url: 'https://example.com/post/2' }),
      item({ id: 'third', url: 'https://example.com/post/3' })
    ]))
  });
  assert.equal(changed, true);
  assert.equal(view.rows[0].children.length, 2);
  assert.equal(view.rows[1].children[0].children[0].attributes.href, 'https://example.com/post/2');
  assert.equal(view.rows[0].children[1].children[0].attributes.href, 'https://example.com/post/3');
  assert.notEqual(view.rows[0].children[0], view.fallback);
  const link = view.rows[0].children[0].children[0];
  assert.equal(link.attributes['aria-label'], '社團成果發表～');
  assert.equal(link.attributes.href, 'https://example.com/post/1');
  assert.equal(link.attributes.rel, 'noopener noreferrer');
  assert.equal(view.grid.dataset.observeMode, 'live');
  assert.match(view.status.textContent, /^已讀取最新動態（2026\/07\/16 19:45 更新）・/);
  assert.equal(view.status.dataset.observeMode, 'live');
  assert.equal(view.rows[0].children[0].children.length, 1);
  assert.equal(link.children[0].tagName, 'img');
  const [date, title] = link.children[1].children;
  assert.equal(title.textContent, '社團成果發表～');
  assert.equal(date.textContent, '2026/07/16');
}

function testKeepsAllImagePostsWithinThePastYear() {
  const rows = Array.from({ length: 20 }, (_, index) => item({
    id: 'post-' + index, url: 'https://example.com/recent/' + index
  }));
  rows.push(item({ id: 'old', url: 'https://example.com/old', publishedAt: '2025-07-16T11:59:59Z' }));
  assert.equal(observe.normalizePayload(payload(rows), NOW).items.length, 20);
}

async function testInvalidPayloadsKeepFallback() {
  const invalid = [
    Object.assign(payload(), { schemaVersion: 2 }),
    Object.assign(payload(), { org: Object.assign({}, payload().org, { id: 71 }) }),
    Object.assign(payload(), { org: Object.assign({}, payload().org, { pageUrl: 'https://example.com/' }) }),
    payload([item({ url: 'javascript:alert(1)' })]),
    payload([item({ title: '<img src=x onerror=alert(1)>' })]),
    payload([])
  ];
  const expected = (value) => (Array.isArray(value.items) && value.items.length === 0
    ? '目前沒有新貼文，先顯示網站內建的動態'
    : '暫時抓不到最新貼文，先顯示網站內建的動態');
  for (const value of invalid) {
    const view = fixture();
    const changed = await refreshUpdates({
      document: view.document, grid: view.grid, status: view.status,
      fetchImpl: async () => response(value)
    });
    assert.equal(changed, false);
    assert.deepEqual(view.rows[0].children, [view.fallback]);
    assert.equal(view.status.textContent, expected(value));
    assert.equal(view.status.dataset.observeMode, 'fallback');
  }
}

async function testFreshnessFollowsTheVisibleCards() {
  const view = fixture();
  const title = view.document.elements['updates-title'] = new FakeElement('h2');
  title.textContent = '近期動態';
  view.status.dataset.snapshotAt = '2026-06-16T12:00:00Z';
  const fail = (now) => refreshUpdates({ document: view.document, now, fetchImpl: async () => response(null, false) });
  await fail(NOW);
  assert.equal(title.textContent, '近期動態');
  await fail(NOW + 1);
  assert.equal(title.textContent, '歷史動態');
  assert.match(view.status.textContent, /2026\/06\/16/);
  // A freshly generated feed can contain older posts.
  const feed = payload([item({ publishedAt: '2026-04-01T12:00:00Z' })]);
  await refreshUpdates({ document: view.document, fetchImpl: async () => response(feed) });
  assert.equal(title.textContent, '近期動態');
  const card = view.rows[0].children[0];
  await fail(NOW);
  assert.equal(view.rows[0].children[0], card);
  assert.match(view.status.textContent, /暫時抓不到.*2026\/07\/16/);
}

async function testHttpFailureKeepsFallback() {
  const view = fixture();
  const changed = await refreshUpdates({
    document: view.document, grid: view.grid, status: view.status,
    fetchImpl: async () => response(payload(), false)
  });
  assert.equal(changed, false);
  assert.deepEqual(view.rows[0].children, [view.fallback]);
}

async function testActualBodyLimitAndMalformedJsonKeepFallback() {
  const oversized = Object.assign(payload(), { padding: '界'.repeat(400000) });
  const responses = [
    response(oversized, true, null),
    response(oversized, true, '100'),
    response('{malformed json', true, null)
  ];
  for (const remoteResponse of responses) {
    const view = fixture();
    const changed = await refreshUpdates({
      document: view.document, grid: view.grid, status: view.status,
      fetchImpl: async () => remoteResponse
    });
    assert.equal(changed, false);
    assert.deepEqual(view.rows[0].children, [view.fallback]);
    assert.equal(view.status.textContent, '暫時抓不到最新貼文，先顯示網站內建的動態');
  }
}

async function testTimeoutKeepsFallback() {
  const view = fixture();
  const fetchImpl = (_url, options) => new Promise((_resolve, reject) => {
    options.signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  const changed = await refreshUpdates({
    document: view.document, grid: view.grid, status: view.status, fetchImpl, timeoutMs: 1
  });
  assert.equal(changed, false);
  assert.deepEqual(view.rows[0].children, [view.fallback]);
}

async function testRendersObserveHostedImageAndRejectsForeignOnes() {
  const image = { url: 'https://chumei.observe.tw/assets/posts/ok.jpg', width: 1440, height: 1920 };
  const view = fixture();
  await refreshUpdates({
    document: view.document, grid: view.grid, status: view.status,
    fetchImpl: async () => response(payload([item({ image })]))
  });
  const card = view.rows[0].children[0];
  const media = card.children[0];
  assert.equal(media.className, 'observe-update-media');
  assert.equal(media.attributes.href, 'https://example.com/post/1');
  assert.equal(media.attributes['aria-label'], '社團成果發表～');
  const img = media.children[0];
  assert.equal(img.attributes.src, image.url);
  assert.equal(img.attributes.alt, '');
  assert.equal(img.attributes.loading, 'lazy');
  assert.equal(img.attributes.referrerpolicy, 'no-referrer');
  assert.equal(img.attributes.width, '1440');
  assert.equal(img.attributes.height, '1920');
  assert.equal(card.children.length, 1);

  for (const unsafe of [
    { url: 'https://scontent.cdninstagram.com/v/expiring.jpg' },
    { url: 'http://chumei.observe.tw/assets/posts/ok.jpg' },
    { url: 'https://chumei.observe.tw.evil.example/assets/x.jpg' },
    { url: 'https://chumei.observe.tw/org/465/' },
    'not-an-object'
  ]) {
    const rejected = fixture();
    const changed = await refreshUpdates({
      document: rejected.document, grid: rejected.grid, status: rejected.status,
      fetchImpl: async () => response(payload([item({ image: unsafe })]))
    });
    assert.equal(changed, false, JSON.stringify(unsafe));
    assert.deepEqual(rejected.rows[0].children, [rejected.fallback]);
  }
}

function testNoRemoteInnerHtmlSink() {
  const source = fs.readFileSync(path.join(__dirname, '../assets/js/observe-updates.js'), 'utf8');
  assert.equal(source.includes('innerHTML'), false);
  assert.equal(observe.normalizeDisplayText('中文~更新!'), '中文～更新！');
}

async function main() {
  const tests = [
    testSuccessReplacesFallbackAtomically,
    testKeepsAllImagePostsWithinThePastYear,
    testInvalidPayloadsKeepFallback,
    testFreshnessFollowsTheVisibleCards,
    testHttpFailureKeepsFallback,
    testActualBodyLimitAndMalformedJsonKeepFallback,
    testTimeoutKeepsFallback,
    testRendersObserveHostedImageAndRejectsForeignOnes,
    testNoRemoteInnerHtmlSink
  ];
  for (const test of tests) {
    await test();
    console.log('ok  ', test.name);
  }
  console.log(`\n${tests.length}/${tests.length} passed`);
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
