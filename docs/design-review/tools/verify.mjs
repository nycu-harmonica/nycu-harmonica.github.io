// Drive the built site: overflow at every width, axe rules, and real interactions.
//   node verify.mjs BASE_URL
// External requests are answered by mocks.mjs. Exits 1 when a check fails.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { installRoutes } from './mocks.mjs';
import { NOW } from './states.mjs';

const base = process.argv[2];
const AXE = readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const PAGES = ['/', '/about/', '/chronology/', '/participate/', '/donate/', '/finance/', '/site-guide/', '/discord/', '/join/', '/1151/', '/p/screen/', '/no-such-page/'];
const WIDTHS = [320, 360, 390, 768, 820, 1024, 1280, 1440];
const failures = [];
let passed = 0;
const check = (ok, name, detail = '') => { if (ok) passed += 1; else failures.push(`${name}${detail ? ` — ${detail}` : ''}`); };
const browser = await chromium.launch();

async function open(path, { width = 390, height = 844, theme = 'light', motion = 'reduce', ...state } = {}) {
  const context = await browser.newContext({ viewport: { width, height }, locale: 'zh-TW', timezoneId: 'Asia/Taipei', colorScheme: theme, reducedMotion: motion, hasTouch: width < 900, permissions: ['clipboard-read', 'clipboard-write'] });
  await installRoutes(context, base, { data: 'normal', agent: 'ok', submit: 'ok', ...state });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date(NOW));
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForTimeout(500);
  return { page, errors, close: () => context.close() };
}

async function layout(path) {
  const { page, errors, close } = await open(path);
  for (const width of WIDTHS) {
    if (path === '/p/screen/' && width < 1024) continue; // 16:9 projection only
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(60);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(over <= 0, `overflow ${path} ${width}`, `${over}px`);
  }
  check(!errors.length, `script errors ${path}`, errors[0]);
  await close();
}

// Text printed over other text: compare the drawn lines of every visible text node with
// the lines that follow it in the page (main content only, 120 lines ahead). Overflow
// checks miss this when the page itself fits.
async function overlaps(path, width) {
  const { page, close } = await open(path, { width, height: 900 });
  await page.waitForTimeout(500);
  const found = await page.evaluate(() => {
    const lines = [], walker = document.createTreeWalker(document.querySelector('main') || document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode, host = node.parentElement;
      if (!node.data.trim() || host.closest('.sr-only, [aria-hidden="true"], [hidden], dialog, script, style, .concert-collage, .concert-hero, .calendar-fallback, .embed-failed, .donate-fallback, details:not([open]) > :not(summary)')) continue;
      const style = getComputedStyle(host);
      if (style.visibility === 'hidden' || style.clipPath !== 'none' || Number(style.opacity) === 0) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) lines.push({ node, text: node.data.trim().slice(0, 18), l: r.left, r: r.right, t: r.top + r.height * 0.25, b: r.bottom - r.height * 0.25 });
    }
    const hits = new Set();
    for (let i = 0; i < lines.length; i += 1) for (let j = i + 1; j < Math.min(lines.length, i + 120); j += 1) {
      const a = lines[i], c = lines[j];
      if (a.node === c.node) continue;
      if (Math.min(a.r, c.r) - Math.max(a.l, c.l) > 2 && Math.min(a.b, c.b) - Math.max(a.t, c.t) > 1) hits.add(`${a.text} × ${c.text}`);
    }
    return [...hits];
  });
  check(!found.length, `overlapping text ${path} ${width}`, found.slice(0, 3).join('; '));
  await close();
}

async function axe(path, theme) {
  const { page, close } = await open(path, { theme, width: path === '/p/screen/' ? 1440 : 390 });
  await page.addScriptTag({ content: AXE }).catch(() => {});
  const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'], iframes: false })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(' | ')} (${v.nodes.length})`));
  check(!violations.length, `axe ${path} ${theme}`, violations.join('; '));
  await close();
}

const flows = {
  async 'phone menu opens, closes with Escape and returns focus'() {
    const { page, close } = await open('/');
    await page.click('#nav-toggle');
    const open1 = await page.locator('#site-nav').isVisible();
    await page.keyboard.press('Escape');
    const focused = await page.evaluate(() => document.activeElement.id);
    await page.click('#nav-toggle');
    await page.mouse.click(200, 800);
    // The panel slides away; it has to be gone, not just on its way, within half a second.
    await page.locator('#site-nav').waitFor({ state: 'hidden', timeout: 500 }).catch(() => {});
    check(!(await page.locator('#site-nav').isVisible()) && new URL(page.url()).pathname === '/', 'menu closes on outside tap');
    check(open1 && !(await page.locator('#site-nav').isVisible()) && focused === 'nav-toggle', 'phone menu', focused);
    await close();
  },
  async 'video strip: arrows, pause, dialog and focus return'() {
    const { page, close } = await open('/about/', { width: 1440, height: 900, motion: 'no-preference' });
    const track = page.locator('#donate-video-track');
    await track.scrollIntoViewIfNeeded();
    const controls = page.locator('[data-strip-controls="donate-video-track"]');
    const rest = await track.evaluate((n) => n.scrollLeft);
    await page.waitForTimeout(500);
    check(await track.evaluate((n) => n.scrollLeft) === rest, 'strip rests until asked');
    await controls.locator('[data-strip-toggle]').click();
    await page.mouse.move(5, 5);
    await track.evaluate(() => document.activeElement.blur());
    const first = await track.evaluate((n) => n.scrollLeft);
    await page.waitForTimeout(700);
    const moved = await track.evaluate((n) => n.scrollLeft);
    await controls.locator('[data-strip-toggle]').click();
    await page.mouse.move(5, 5);
    const stoppedAt = await track.evaluate((n) => n.scrollLeft);
    await page.waitForTimeout(500);
    check(moved > first && Math.abs(await track.evaluate((n) => n.scrollLeft) - stoppedAt) < 1, 'strip pause', `${first} ${moved} ${stoppedAt}`);
    await controls.locator('[data-strip-step="1"]').click();
    await page.waitForTimeout(900);
    check(await track.evaluate((n) => n.scrollLeft) > stoppedAt + 300, 'strip next');
    await controls.locator('[data-strip-step="-1"]').click();
    await page.waitForTimeout(900);
    const preview = track.locator('[data-video-id]').first();
    await preview.click();
    check(await page.locator('[data-video-dialog] iframe').count() === 1, 'video dialog plays');
    await page.locator('[data-video-dialog] button[type=submit]').click();
    await page.waitForTimeout(250);
    check(await page.locator('[data-video-dialog] iframe').count() === 0, 'video dialog stops on close');
    await close();
  },
  async 'calendar and donation form fail visibly, then recover'() {
    for (const [path, selector, fold] of [['/', '[data-calendar-embed]', '[data-agenda-full] summary'], ['/donate/', '.donate-embed', '[data-donate-inline] summary']]) {
      const { page, close } = await open(path, { data: 'error' });
      await page.locator(fold).click();
      const embed = page.locator(selector);
      await embed.scrollIntoViewIfNeeded();
      const failed = embed.locator('.embed-failed');
      await failed.waitFor({ state: 'visible', timeout: 3000 }).catch(() => {});
      check(await failed.isVisible() && !(await embed.locator('iframe').isVisible()), `${path} embed failure card`);
      await embed.locator('[data-embed-retry]').click();
      await page.waitForTimeout(300);
      check(await failed.isVisible(), `${path} retry reports a second failure`);
      await page.context().route(/generate_204/, (route) => route.fulfill({ status: 204 }));
      await embed.locator('[data-embed-retry]').click();
      await page.waitForTimeout(300);
      check(await embed.locator('iframe').isVisible(), `${path} retry recovers`);
      await close();
      const good = await open(path);
      await good.page.locator(fold).click();
      const ok = good.page.locator(selector);
      await ok.scrollIntoViewIfNeeded();
      await good.page.waitForTimeout(5200);
      check(await ok.locator('iframe').isVisible() && !(await ok.locator('.embed-failed').isVisible()) && await ok.locator('.calendar-loading').isHidden(), `${path} embed stays when reachable`);
      await good.close();
    }
  },
  async 'navigation marks the calendar while it is in view'() {
    const { page, close } = await open('/', { width: 1440, height: 900 });
    await page.click('#site-nav a[href$="#calendar"]');
    await page.waitForTimeout(500);
    check(await page.locator('#site-nav a[aria-current="location"]').innerText() === '活動', 'calendar nav current');
    await close();
  },
  async 'chronology decades: jump, current mark, live render equals static'() {
    const { page, close } = await open('/chronology/', { width: 820, height: 1180 });
    const live = await page.locator('.chronology-item').count();
    const mode = await page.locator('[data-sheet-status]').getAttribute('data-sheet-mode');
    await page.locator('[data-chronology-decades] a', { hasText: '1990' }).click();
    await page.waitForTimeout(500);
    const top = await page.locator('#decade-1990 h2').evaluate((n) => n.getBoundingClientRect().top);
    const current = await page.locator('[data-chronology-decades] a[aria-current]').innerText();
    const headerBottom = await page.locator('[data-chronology-decades]').evaluate((n) => n.getBoundingClientRect().bottom);
    check(mode === 'live' && current.startsWith('1990') && top >= headerBottom && top < 400, 'decade jump', `${mode} ${current} ${top} ${headerBottom}`);
    await close();
    const fallback = await open('/chronology/', { data: 'error' });
    check(await fallback.page.locator('.chronology-item').count() === live && await fallback.page.locator('[data-sheet-status]').getAttribute('data-sheet-mode') === 'fallback', 'chronology fallback keeps every record');
    await fallback.close();
  },
  async 'chronology: search and type filter narrow the list and recover'() {
    const { page, close } = await open('/chronology/');
    const shown = () => page.locator('[data-chronology-event]:not([hidden])').count();
    const all = await shown();
    await page.click('[data-kind="contest"]');
    const contests = await shown();
    await page.fill('[data-chronology-search]', '四重奏');
    const both = await shown();
    check(contests > 5 && contests < all && both > 0 && both < contests, 'chronology filter', `${all} ${contests} ${both}`);
    check((await page.locator('[data-chronology-found]').innerText()).includes(String(both)), 'chronology filter count');
    await page.fill('[data-chronology-search]', '不存在的活動');
    check(await page.locator('[data-chronology-none]').isVisible(), 'chronology no match message');
    await page.click('[data-chronology-reset]');
    check(await shown() === all, 'chronology filter reset');
    await close();
  },
  async 'videos step through and stop at both ends'() {
    const { page, close } = await open('/about/');
    await page.locator('#donate-video-track li:not([aria-hidden]) [data-video-id]').first().click();
    const read = () => page.evaluate(() => [document.querySelector('[data-video-playing]').textContent, document.querySelector('[data-video-count]').textContent]);
    const first = await read();
    await page.click('[data-video-step="1"]');
    const second = await read();
    await page.click('[data-video-step="-1"]');
    const back = await read();
    const ends = await page.evaluate(() => [document.querySelector('[data-video-step="-1"]').disabled, document.activeElement === document.querySelector('[data-video-step="1"]')]);
    check(first[0] !== second[0] && second[1].startsWith('2／') && back[0] === first[0] && ends.every(Boolean), 'home video steps', JSON.stringify([first, second, back, ends]));
    await page.keyboard.press('Escape');
    await page.locator('[data-video-dialog]').waitFor({ state: 'hidden', timeout: 1000 }).catch(() => {});
    // The player is removed in the close event, just after the dialog disappears.
    await page.locator('[data-video-player] iframe').waitFor({ state: 'detached', timeout: 1000 }).catch(() => {});
    check(!(await page.locator('[data-video-dialog]').isVisible()) && !(await page.locator('[data-video-player] iframe').count()), 'home video closes and stops');
    await close();
  },
  async 'chronology shows the highlights on their own, with live data too'() {
    const { page, close } = await open('/chronology/');
    await page.locator('[data-sheet-status][data-sheet-mode="live"]').waitFor({ state: 'attached' });
    await page.click('[data-chronology-tools] [data-kind="key"]');
    const shown = await page.locator('[data-chronology-event]:visible').count();
    check(shown > 5 && shown === await page.locator('.chronology-item.is-key').count(), 'chronology highlights', String(shown));
    await close();
  },
  async 'Discord page settles when its script never arrives'() {
    const { page, close } = await open('/discord/');
    await page.route(/\/js\/discord\..*js/, (route) => route.abort());
    await page.reload({ waitUntil: 'load' });
    await page.waitForTimeout(300);
    const state = await page.evaluate(() => [document.querySelector('[data-discord-card]').dataset.live, document.querySelector('[data-copy-invite]').hidden, document.querySelector('[data-discord-status]').textContent]);
    check(state[0] === 'offline' && state[1] === true && state[2] === '' && await page.locator('[data-discord-join]').isVisible(), 'Discord without its script', JSON.stringify(state));
    await close();
  },
  async 'phones jump between decades with one select that follows the page'() {
    const { page, close } = await open('/chronology/', { width: 390, height: 844 });
    const jump = page.locator('[data-chronology-jump] select');
    const first = await page.evaluate(() => ({ options: [...document.querySelectorAll('[data-chronology-jump] option')].map((o) => o.textContent), links: document.querySelector('[data-chronology-decades]').offsetHeight, record: Math.round(document.querySelector('.chronology-item').getBoundingClientRect().top), search: Math.round(document.querySelector('.chronology-search').getBoundingClientRect().top) }));
    check(first.options.length === 7 && first.options[0] === '2020 年代（11 筆）' && first.links === 0 && first.search < 300 && first.record < 620, 'decade select', JSON.stringify(first));
    for (const decade of ['1980', '1980', '1970']) {
      await jump.selectOption(`decade-${decade}`);
      await page.waitForTimeout(300);
      const seen = await page.evaluate((d) => [document.querySelector(`#decade-${d} h2`).getBoundingClientRect().top, document.querySelector('[data-chronology-jump]').getBoundingClientRect().bottom], decade);
      check(seen[0] >= seen[1] - 1 && seen[0] < 300, `select lands on ${decade}`, seen.map(Math.round).join(' '));
    }
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(200);
    check(await jump.inputValue() === 'decade-2020', 'select follows scrolling');
    await page.fill('[data-chronology-search]', '四重奏');
    check(await jump.locator('option:disabled').count() > 0, 'empty decades cannot be chosen');
    await page.fill('[data-chronology-search]', '');
    await jump.focus();
    await jump.selectOption('decade-2010');
    await page.waitForTimeout(200);
    check(await jump.evaluate((n) => n === document.activeElement), 'choosing a decade keeps focus on the select');
    await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });
    await page.waitForTimeout(200);
    // At this size the decade control is folded behind the filter button.
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await page.click('[data-chronology-more]');
    const steps = [];
    for (const decade of ['2000', '1990', '1980']) { await jump.selectOption(`decade-${decade}`); await page.waitForTimeout(250); steps.push(await jump.inputValue()); }
    check(steps.join() === 'decade-2000,decade-1990,decade-1980', 'select keeps the chosen decade at larger text', steps.join(' '));
    await close();
  },
  async 'syncing the chronology does not move the page on a phone'() {
    // The page only counts as loaded once the sheet has answered, so put the two states in by hand.
    const { page, close } = await open('/chronology/', { width: 390, height: 844 });
    const at = (mode) => page.evaluate((mode) => { document.querySelector('[data-sheet-status]').dataset.sheetMode = mode; return [document.querySelector('[data-chronology-search]'), document.querySelector('.chronology-item')].map((n) => Math.round(n.getBoundingClientRect().top)); }, mode);
    const loading = await at('loading'), live = await at('live');
    check(String(loading) === String(live), 'chronology sync keeps its place', `${loading} ${live}`);
    await close();
  },
  async 'larger default text keeps the donation steps and the decade select in place'() {
    const donate = await open('/donate/', { width: 1024, height: 800 });
    for (const size of [20, 24]) {
      await donate.page.evaluate((size) => { document.documentElement.style.fontSize = `${size}px`; }, size);
      await donate.page.waitForTimeout(200);
      const over = await donate.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      check(over <= 0, `donation steps at ${size}px text`, `${over}px`);
    }
    await donate.close();
    const short = await open('/chronology/', { width: 568, height: 320 });
    const wide = await short.page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(wide <= 0, 'decade select on a short screen', `${wide}px`);
    await short.close();
    const large = await open('/chronology/', { width: 320, height: 700 });
    await large.page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await large.page.waitForTimeout(300);
    await large.page.click('[data-chronology-more]');
    check(await large.page.locator('[data-chronology-jump]').isVisible() && !(await large.page.locator('[data-chronology-decades]').isVisible()), 'one decade control at large text');
    await large.close();
    const huge = await open('/chronology/', { width: 660, height: 900 });
    await huge.page.evaluate(() => { document.documentElement.style.fontSize = '40px'; });
    await huge.page.waitForTimeout(300);
    if (await huge.page.locator('[data-chronology-more]').isVisible()) await huge.page.click('[data-chronology-more]');
    check(await huge.page.locator('[data-chronology-jump]:visible, [data-chronology-decades]:visible').count() === 1, 'one decade control at very large text');
    await huge.close();
  },
  async 'an event without a date shows no day'() {
    const { page, close } = await open('/');
    const text = await page.locator('[data-agenda-item]', { hasText: '時間地點待公告' }).locator('.agenda-date').innerText();
    check(text.replace(/\s+/g, '') === '2027年3月日期未定', 'undated event', text.replace(/\s+/g, ' '));
    const row = page.locator('[data-agenda-item]', { hasText: '時間地點待公告' });
    for (const [day, shown] of [['2027-03-01', true], ['2027-03-20', true], ['2027-04-01', false]]) {
      await page.clock.setFixedTime(new Date(`${day}T12:00:00+08:00`));
      await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      check(await row.isVisible() === shown && !(await row.evaluate((n) => n.classList.contains('is-now'))), `undated event on ${day}`);
    }
    await close();
  },
  async 'a failed donation form keeps a way to open it when folded'() {
    const { page, close } = await open('/donate/', { data: 'error' });
    const outer = page.locator('.donate-card-main .donate-card-actions > .btn');
    await page.locator('[data-donate-inline] summary').click();
    await page.locator('.donate-embed .embed-failed').waitFor({ state: 'visible' });
    const open1 = await outer.isVisible();
    await page.locator('[data-donate-inline] summary').click();
    check(!open1 && await outer.isVisible(), 'donation button after folding', `${open1} ${await outer.isVisible()}`);
    await close();
  },
  async 'the menu scrim covers the page and adds no scroll'() {
    const short = await open('/no-such-page/', { width: 820, height: 1600 });
    const extra = await short.page.evaluate(() => { const plain = document.documentElement.scrollHeight; const s = document.createElement('style'); s.textContent = '.site-header::after { display: none !important; }'; document.head.append(s); return plain - document.documentElement.scrollHeight; });
    check(extra === 0, 'scrim adds no scroll', `${extra}px`);
    await short.close();
    const { page, close } = await open('/1151/', { width: 1280, height: 800 });
    await page.addStyleTag({ content: 'html { font-size: 20px !important; }' });
    await page.waitForTimeout(300);
    await page.click('#nav-toggle');
    await page.waitForTimeout(300);
    check(await page.evaluate(() => getComputedStyle(document.querySelector('.site-header'), '::after').opacity) === '1', 'scrim on the folded desktop menu');
    await close();
  },
  async 'opening the calendar brings its loading state into view'() {
    const { page, close } = await open('/', { delay: 1500 });
    await page.locator('[data-agenda-full] summary').click();
    await page.waitForTimeout(500);
    const seen = await page.evaluate(() => { const hint = document.querySelector('.calendar-loading').getBoundingClientRect(), fold = document.querySelector('[data-agenda-full] summary').getBoundingClientRect(), header = document.querySelector('.site-header').getBoundingClientRect().bottom; return { hint: [Math.round(hint.top), Math.round(hint.bottom)], fold: Math.round(fold.top), header: Math.round(header) }; });
    check(seen.hint[0] > seen.header && seen.hint[1] < 844 && seen.fold >= seen.header - 1, 'calendar loading in view', JSON.stringify(seen));
    const at = await page.evaluate(() => scrollY);
    await page.locator('[data-agenda-full] summary').click();
    await page.waitForTimeout(200);
    check(Math.abs(await page.evaluate(() => scrollY) - at) < 2, 'closing the calendar does not scroll');
    await close();
  },
  async 'opened folds keep their button on screen'() {
    for (const [path, fold, width] of [['/donate/', '[data-donate-inline]', 1280], ['/donate/', '[data-donate-inline]', 390], ['/', '[data-agenda-full]', 1280], ['/', '[data-agenda-full]', 390]]) {
      const { page, close } = await open(path, { width, height: 800 });
      const button = page.locator(`${fold} summary`);
      await button.evaluate((n) => scrollTo({ top: n.getBoundingClientRect().top + scrollY - 700, behavior: 'instant' }));
      await button.focus();
      await page.keyboard.press('Enter');
      await page.waitForTimeout(400);
      const seen = await page.evaluate((fold) => { const b = document.querySelector(`${fold} summary`).getBoundingClientRect(), c = document.querySelector(`${fold} summary`).nextElementSibling.getBoundingClientRect(); return [Math.round(b.top), Math.round(document.querySelector('.site-header').getBoundingClientRect().bottom), Math.round(c.top)]; }, fold);
      check(seen[0] >= seen[1] && seen[2] < 700, `opened fold ${path} ${fold} ${width}`, seen.join(' '));
      await close();
    }
  },
  async 'the concert section bar sticks again after the text shrinks back'() {
    const { page, close } = await open('/1151/');
    const pinned = () => page.evaluate(() => getComputedStyle(document.querySelector('.concert-nav')).position === 'sticky');
    const before = await pinned();
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.waitForTimeout(300);
    const large = await pinned();
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.waitForTimeout(300);
    check(before && !large && await pinned(), 'section bar after resizing text', `${before} ${large} ${await pinned()}`);
    await close();
  },
  async 'finance column names sit over their own numbers'() {
    for (const width of [390, 820, 1440]) {
      const { page, close } = await open('/finance/', { width, height: 900 });
      const off = await page.evaluate(() => [...document.querySelectorAll('.finance-breakdown section')].flatMap((section) => {
        const right = (n) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect().right; };
        const [share, amount] = section.querySelectorAll('h2 small span');
        return [...section.querySelectorAll('.finance-list dd')].flatMap((dd) => [right(dd.querySelector('.finance-share')) - right(share), right(dd.lastChild) - right(amount)]);
      }));
      check(off.length > 8 && off.every((x) => Math.abs(x) <= 2), `finance columns ${width}`, off.map(Math.round).join(' '));
      await close();
    }
  },
  async 'finance columns stay inside the page and aligned at larger text'() {
    const { page, close } = await open('/finance/', { width: 320, height: 700 });
    for (const size of ['20px', '200%']) {
      await page.evaluate((size) => { document.documentElement.style.fontSize = size; }, size);
      await page.waitForTimeout(300);
      const [columns, totals, names, values] = await page.evaluate(() => [document.querySelector('.finance-breakdown section').getBoundingClientRect().right, document.querySelector('.finance-totals').getBoundingClientRect().right, document.querySelector('.finance-breakdown h2 small span').getBoundingClientRect().left, document.querySelector('.finance-share').getBoundingClientRect().left]);
      check(columns <= totals + 1 && Math.abs(names - values) <= 2, `finance columns at ${size} text`, [columns, totals, names, values].map(Math.round).join(' '));
    }
    await close();
  },
  async 'event actions line up along the bottom of the desktop cards'() {
    const { page, close } = await open('/', { width: 1440, height: 900 });
    const bottoms = await page.locator('[data-agenda-item]:visible .agenda-actions').evaluateAll((rows) => rows.map((n) => Math.round(n.getBoundingClientRect().bottom)));
    check(bottoms.length > 1 && Math.max(...bottoms) - Math.min(...bottoms) <= 1, 'event action line', bottoms.join(' '));
    await close();
  },
  async 'the concert sections move into the menu when their bar cannot stay pinned'() {
    const { page, close } = await open('/1151/', { width: 320, height: 700 });
    const entries = page.locator('.concert-menu-item a');
    check(!(await entries.first().isVisible()), 'no section links in the menu at normal size');
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await page.waitForTimeout(300);
    await page.evaluate(() => scrollTo({ top: 3000, behavior: 'instant' }));
    await page.click('#nav-toggle');
    await page.waitForTimeout(300);
    check(await entries.count() === 5 && await entries.first().isVisible(), 'section links in the menu', String(await entries.count()));
    await entries.filter({ hasText: '製作名單' }).click();
    await page.waitForTimeout(500);
    const seen = await page.evaluate(() => [document.querySelector('#credits').getBoundingClientRect().top, document.querySelector('.site-header').getBoundingClientRect().bottom, document.querySelector('#nav-toggle').getAttribute('aria-expanded')]);
    check(Math.abs(seen[0] - seen[1]) < 40 && seen[2] === 'false', 'menu jump to the credits', seen.join(' '));
    await close();
  },
  async 'larger desktop text leaves the concert header as it was'() {
    const { page, close } = await open('/1151/', { width: 1440, height: 900 });
    const read = () => page.evaluate(() => [document.querySelectorAll('.concert-menu-item:not([hidden])').length, document.querySelector('.site-header').offsetHeight, getComputedStyle(document.querySelector('.concert-nav')).position]);
    const before = await read();
    await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
    await page.waitForTimeout(300);
    const large = await read();
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.waitForTimeout(300);
    const after = await read();
    check(large[0] === 0 && large[1] <= 84 && String(before) === String(after), 'concert header at 20px desktop text', JSON.stringify([before, large, after]));
    await close();
  },
  async 'shared header stays on one row at every width and text size'() {
    const { page, close } = await open('/', { width: 1440, height: 900 });
    const seen = [];
    for (const [width, size] of [[1440, 16], [1440, 20], [1440, 24], [1200, 20], [1080, 16], [1079, 16], [390, 16], [320, 16]]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate((px) => { document.documentElement.style.fontSize = `${px}px`; }, size);
      await page.waitForTimeout(200);
      const [height, spill] = await page.evaluate(() => [document.querySelector('.site-header').offsetHeight, document.documentElement.scrollWidth - innerWidth]);
      if (height > size * 4 + 4 || spill > 0) seen.push([width, size, height, spill].join('/'));
    }
    check(!seen.length, 'header on one row', seen.join(' '));
    // Folded at large text on a desktop: the menu opens, Escape closes it, and going back to normal text leaves nothing open.
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '24px'; });
    await page.click('#nav-toggle');
    await page.waitForTimeout(300);
    const opened = await page.locator('#site-nav a[href="/about/"]').isVisible();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const closed = !(await page.locator('#site-nav').isVisible()) && await page.evaluate(() => document.activeElement.id === 'nav-toggle');
    await page.click('#nav-toggle');
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.waitForTimeout(300);
    const reset = await page.evaluate(() => [document.querySelector('#site-nav').classList.contains('open'), document.querySelector('#nav-toggle').getAttribute('aria-expanded'), getComputedStyle(document.querySelector('.site-header'), '::after').opacity].join());
    check(opened && closed && reset === 'false,false,0', 'folded desktop menu', `${opened} ${closed} ${reset}`);
    await close();
  },
  async 'inner pages share one header style'() {
    for (const width of [390, 1440]) {
      const seen = [];
      for (const path of ['/about/', '/donate/', '/participate/', '/chronology/', '/finance/', '/site-guide/']) {
        const { page, close } = await open(path, { width, height: 900 });
        seen.push(await page.evaluate(() => { const head = document.querySelector('.page-hero'), title = head.querySelector('h1'); return [getComputedStyle(head).backgroundImage, getComputedStyle(title).fontSize, getComputedStyle(title).color, Math.round(title.getBoundingClientRect().left)].join('|'); }));
        await close();
      }
      check(new Set(seen).size === 1, `one page header at ${width}px`, [...new Set(seen)].join('  '));
    }
  },
  async 'small text in the page header keeps its contrast'() {
    for (const theme of ['light', 'dark']) for (const path of ['/about/', '/donate/', '/finance/']) for (const width of [390, 1440]) {
      const { page, close } = await open(path, { width, height: 900, theme });
      const low = await page.evaluate(() => {
        const parse = (text) => text.match(/[\d.]+/g).slice(0, 3).map(Number);
        const light = (rgb) => { const [r, g, b] = rgb.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        const head = document.querySelector('.page-hero'), box = head.getBoundingClientRect();
        const stops = [...getComputedStyle(head).backgroundImage.matchAll(/(rgb\([^)]+\)) ([\d.]+)%/g)].map((m) => [parse(m[1]), m[2] / 100]);
        // Where a point falls on a 135deg gradient, then the colour there.
        const at = (x, y) => { const t = ((x - box.left) + (y - box.top)) / (box.width + box.height); let i = 1; while (i < stops.length - 1 && stops[i][1] < t) i += 1; const [a, p] = stops[i - 1], [b, q] = stops[i], k = Math.min(1, Math.max(0, (t - p) / (q - p))); return a.map((v, n) => v + (b[n] - v) * k); };
        const range = document.createRange();
        return [...head.querySelectorAll('.page-lede, .page-hero-kicker, figcaption, a:not(.btn)')].flatMap((node) => { range.selectNodeContents(node); const r = range.getBoundingClientRect(), fg = light(parse(getComputedStyle(node).color)); const bg = light(at(r.right, r.bottom)); const ratio = (fg + 0.05) / (bg + 0.05); return ratio < 4.5 ? [`${node.className || node.tagName} ${ratio.toFixed(2)}`] : []; });
      });
      check(!low.length, `page header contrast ${path} ${width} ${theme}`, low.join(', '));
      await close();
    }
  },
  async 'cast list opens gradually and ends at full height'() {
    for (const motion of ['no-preference', 'reduce']) {
      const { page, close } = await open('/1151/', { width: 390, motion });
      const cast = page.locator('.concert-cast').first();
      const before = (await cast.boundingBox()).height;
      await cast.locator('summary').click();
      await page.waitForTimeout(400);
      const list = await cast.locator('dl').first().boundingBox();
      const opened = await cast.boundingBox();
      const next = await cast.evaluate((node) => node.closest('li').nextElementSibling.getBoundingClientRect().top);
      await cast.locator('summary').click();
      await page.waitForTimeout(400);
      const after = (await cast.boundingBox()).height;
      check(opened.height > before + 20 && list.y + list.height <= opened.y + opened.height && next >= opened.y + opened.height && after === before, `cast list, ${motion}`, [before, opened.height, after].join(' '));
      await close();
    }
  },
  async 'Discord count can be reloaded after a failure'() {
    const { page, close } = await open('/discord/');
    let fail = true;
    await page.route(/discord\.com\/api/, (route) => fail ? route.fulfill({ status: 500 }) : route.fulfill({ json: { approximate_member_count: 70, approximate_presence_count: 11, guild: {} }, headers: { 'access-control-allow-origin': '*' } }));
    await page.reload();
    const retry = page.locator('[data-discord-retry]');
    await retry.waitFor({ timeout: 3000 });
    fail = false;
    await retry.click();
    await page.locator('[data-discord-card][data-live="true"]').waitFor({ timeout: 3000 }).catch(() => {});
    check(await page.locator('[data-discord-members]').innerText() === '70' && !(await retry.isVisible()), 'Discord retry');
    await close();
  },
  async 'main menu is listed without JavaScript'() {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 }, locale: 'zh-TW' });
    await installRoutes(context, base, { data: 'normal', agent: 'ok', submit: 'ok' });
    const page = await context.newPage();
    const seen = [];
    for (const path of ['/about/', '/1151/']) for (const width of [390, 1440]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(base + path, { waitUntil: 'load' });
      if (!(await page.locator('#site-nav a[href="/chronology/"]').isVisible()) || await page.locator('#nav-toggle').isVisible()) seen.push(path + width);
    }
    check(!seen.length, 'menu without JavaScript', seen.join(' '));
    await context.close();
  },
  async 'opening the calendar leaves the event list on screen'() {
    const { page, close } = await open('/#calendar', { width: 390, height: 844, delay: 1500 });
    await page.locator('[data-agenda-full] summary').click();
    await page.waitForTimeout(400);
    const seen = await page.evaluate(() => { const rows = [...document.querySelectorAll('[data-agenda-item]:not([hidden])')].map((n) => n.getBoundingClientRect()); return [Math.round(rows.at(-1).bottom), document.querySelector('.site-header').offsetHeight, Math.round(document.querySelector('.calendar-loading').getBoundingClientRect().bottom)]; });
    check(seen[0] > seen[1] + 60 && seen[2] < 844, 'event list stays while the calendar opens', seen.join(' '));
    await close();
  },
  async 'every upcoming event offers a next step'() {
    const { page, close } = await open('/');
    const rows = await page.locator('[data-agenda-item]:visible').evaluateAll((items) => items.map((item) => ({ pending: /時間.*待公告/.test(item.textContent), links: [...item.querySelectorAll('.agenda-actions a')].map((a) => a.href) })));
    const dates = rows.flatMap((row) => row.links).filter((href) => href.includes('calendar/render')).map((href) => new URL(href).searchParams.get('dates'));
    check(rows.length > 0 && rows.every((row) => row.links.length <= 1 && row.links.some((href) => href.includes('calendar/render')) === !row.pending), 'event actions', JSON.stringify(rows.map((row) => row.links.length)));
    check(dates.includes('20270104/20270108') && dates.includes('20270113T193000/20270113T220000'), 'add-to-calendar dates', dates.join(' '));
    await close();
  },
  async 'agenda hides past events and explains an empty calendar'() {
    const { page, close } = await open('/');
    const before = await page.locator('[data-agenda-item]:visible').count();
    await page.clock.setFixedTime(new Date('2027-01-14T12:00:00+08:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    const after = await page.locator('[data-agenda-item]:visible').count();
    check(before === 3 && after === 1, 'agenda drops past events', `${before} ${after}`);
    await page.clock.setFixedTime(new Date('2028-01-01T12:00:00+08:00'));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    check(await page.locator('[data-agenda-empty]').isVisible(), 'agenda empty message');
    await close();
  },
  async 'chat stays usable at 320 px with doubled text'() {
    const { page, close } = await open('/', { width: 320, height: 700 });
    await page.addStyleTag({ content: 'html { font-size: 200% !important; }' });
    await page.click('#nav-toggle');
    await page.click('#site-nav [data-agent-open]');
    await page.locator('deep-chat:not([hidden])').waitFor();
    await page.locator('[data-agent-question]').first().click();
    await page.locator('#website-agent-sources a').first().waitFor({ timeout: 5000 });
    const thread = await page.evaluate(() => { const r = document.querySelector('deep-chat').shadowRoot.querySelector('#messages').getBoundingClientRect(); const d = document.querySelector('#website-agent-dialog').getBoundingClientRect(); return Math.min(r.bottom, d.bottom) - Math.max(r.top, d.top); });
    check(thread > 200, 'chat thread at large text', `${Math.round(thread)}px`);
    await close();
  },
  async 'live refresh leaves unchanged records and focus alone'() {
    const { page, close } = await open('/chronology/', { delay: 700 });
    await page.locator('.chronology-source').nth(3).focus();
    await page.evaluate(() => { window.firstItem = document.querySelector('.chronology-item'); });
    await page.waitForTimeout(1500);
    const kept = await page.evaluate(() => window.firstItem === document.querySelector('.chronology-item') && document.activeElement.matches('.chronology-source'));
    check(kept && await page.locator('[data-sheet-status]').getAttribute('data-sheet-mode') === 'live', 'chronology keeps nodes and focus');
    await close();
  },
  async 'updates explain a failed refresh and keep the last posts'() {
    const { page, close } = await open('/', { data: 'error' });
    const status = page.locator('#observe-updates-status');
    check((await status.boundingBox()).width > 100 && (await status.innerText()).includes('暫時抓不到'), 'updates fallback notice');
    check(await page.locator('#observe-update-track > li:not([data-strip-copy])').count() === 3, 'updates fallback posts');
    await close();
  },
  async 'chat answers, reports errors and recovers when the component is blocked'() {
    const good = await open('/');
    await good.page.click('#nav-toggle').then(() => good.page.click('#site-nav [data-agent-open]'));
    await good.page.locator('deep-chat:not([hidden])').waitFor();
    await good.page.locator('[data-agent-question]').first().click();
    await good.page.locator('#website-agent-sources a').first().waitFor({ timeout: 5000 });
    check(await good.page.locator('#website-agent-sources a').count() === 2, 'chat answer with sources');
    await good.page.click('#website-agent-clear');
    check(await good.page.locator('#website-agent-suggestions').isVisible(), 'chat clear restores suggestions');
    await good.page.keyboard.press('Escape');
    // The dialog's close event, which moves focus, is dispatched asynchronously.
    await good.page.waitForFunction(() => document.activeElement.id === 'nav-toggle', null, { timeout: 2000 }).catch(() => {});
    check(!(await good.page.locator('#website-agent-dialog').isVisible()) && await good.page.evaluate(() => document.activeElement.id) === 'nav-toggle', 'chat closes with Escape and returns focus');
    await good.close();
    const bad = await open('/', { agent: 'blocked' });
    await bad.page.click('#nav-toggle').then(() => bad.page.click('#site-nav [data-agent-open]'));
    await bad.page.locator('#website-agent-retry').waitFor();
    await bad.page.unroute(/deepChat/).catch(() => {});
    await bad.page.context().unroute(/deepChat\.bundle/);
    await bad.page.click('#website-agent-retry');
    await bad.page.locator('deep-chat:not([hidden])').waitFor({ timeout: 5000 }).catch(() => {});
    check(await bad.page.locator('deep-chat').isVisible(), 'chat retry after blocked load');
    await bad.close();
  },
  async 'failed question can be retried in place'() {
    const { page, close } = await open('/', { agent: 'error', width: 1440, height: 900 });
    await page.click('#site-nav [data-agent-open]');
    await page.locator('deep-chat:not([hidden])').waitFor();
    await page.locator('[data-agent-question]').first().click();
    const again = page.locator('#website-agent-sources button');
    await again.waitFor({ timeout: 5000 });
    await again.click();
    await page.waitForTimeout(600);
    const asked = await page.evaluate(() => document.querySelector('deep-chat').shadowRoot.querySelectorAll('.user-message-text').length);
    check(asked === 2, 'chat retry question', String(asked));
    await close();
  },
  async 'desktop chat leaves the page usable'() {
    const { page, close } = await open('/', { width: 1440, height: 900 });
    const ask = page.locator('#site-nav [data-agent-open]'), dialog = page.locator('#website-agent-dialog');
    await ask.click();
    await page.locator('deep-chat:not([hidden])').waitFor();
    await page.waitForTimeout(300);
    const box = await dialog.boundingBox();
    await page.mouse.move(300, 500);
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(300);
    const after = await dialog.boundingBox();
    const moved = await page.evaluate(() => [scrollY, document.querySelector('#website-agent-dialog').matches(':modal')].join());
    check(Number.parseInt(moved, 10) > 400 && moved.endsWith(',false') && Math.abs(box.y - after.y) < 1 && box.x + box.width <= 1440 && after.y + after.height <= 900 && after.y > 64, 'chat panel stays while the page scrolls', `${moved} ${JSON.stringify(after)}`);
    await page.locator('[data-agenda-full] > summary').click();
    check(await dialog.isVisible(), 'chat panel stays open while the page is used');
    await ask.click();
    await page.keyboard.press('Escape');
    check(!(await dialog.isVisible()) && await page.evaluate(() => document.activeElement.hasAttribute('data-agent-open')), 'chat panel closes with Escape and returns focus');
    // After a suggested question, during a long answer in a low window, and after shrinking to a tiny window.
    await page.setViewportSize({ width: 1280, height: 640 });
    await ask.click();
    for (let round = 0; round < 3; round += 1) {
      if (await page.locator('#website-agent-suggestions').isVisible()) await page.locator('[data-agent-question]').first().click();
      else { await page.evaluate(() => document.querySelector('deep-chat').submitUserMessage({ text: '再說一次' })); }
      await page.waitForTimeout(700);
    }
    const low = await dialog.boundingBox();
    check(low.y >= 64, 'long chat stays below the header', JSON.stringify(low));
    await page.setViewportSize({ width: 1280, height: 400 });
    await page.waitForTimeout(400);
    const tiny = await page.locator('.website-agent-close').boundingBox();
    check(tiny.y >= 0 && tiny.y + tiny.height <= 400, 'close button stays on screen in a tiny window', JSON.stringify(tiny));
    await page.keyboard.press('Escape');
    check(!(await dialog.isVisible()), 'Escape works after a suggested question');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    // A short window or a phone: back to the full dialog.
    for (const change of ['short', 'phone']) {
      if (change === 'short') await page.setViewportSize({ width: 1440, height: 500 });
      else { await page.setViewportSize({ width: 390, height: 844 }); await page.click('#nav-toggle'); }
      await ask.click();
      check(await dialog.evaluate((node) => node.matches(':modal')), `chat is a full dialog, ${change === 'short' ? 'short window' : 'phone'}`);
      await page.keyboard.press('Escape');
    }
    await close();
  },
  async 'chronology filters fit their buttons and keep apart on phones'() {
    const { page, close } = await open('/chronology/', { width: 390 });
    for (const [width, size] of [[320, 16], [360, 16], [390, 16], [360, 20], [390, 24]]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate((px) => { document.documentElement.style.fontSize = `${px}px`; }, size);
      await page.waitForTimeout(150);
      const wide = await page.locator('.chronology-kinds button').evaluateAll((nodes) => nodes.filter((n, i, all) => { const range = document.createRange(); range.selectNodeContents(n); const text = range.getBoundingClientRect(), box = n.getBoundingClientRect(); return text.left < box.left || text.right > box.right || (parseFloat(getComputedStyle(document.documentElement).fontSize) === 16 && (box.top - all[0].getBoundingClientRect().top > 60 || all.some((other) => { const r = other.getBoundingClientRect(); return other !== n && r.top === box.top && Math.max(r.left - box.right, box.left - r.right) < 7; }))); }).map((n) => n.textContent));
      check(!wide.length, `filters at ${width}px, ${size}px text`, wide.join(' '));
    }
    await close();
  },
  async 'section titles and arrow links follow one style'() {
    for (const width of [390, 1440]) {
      const sizes = new Set(), lined = [];
      for (const path of ['/', '/about/', '/donate/', '/participate/', '/finance/', '/site-guide/', '/chronology/', '/1151/']) {
        const { page, close } = await open(path, { width, height: 900 });
        const seen = await page.evaluate(() => {
          const shown = (n) => n.offsetParent && !n.closest('.site-header, footer, dialog');
          return [[...document.querySelectorAll('.section-head h2, .about-page > section > h2, .donate-details h2, .participate h2, .finance-breakdown h2, .page-body > .prose > h2')].filter(shown).map((n) => getComputedStyle(n).fontSize),
            [...document.querySelectorAll('main a')].filter((n) => shown(n) && /[→↗↓]$/.test((n.textContent + getComputedStyle(n, '::after').content.replaceAll('"', '')).trim()) && getComputedStyle(n).textDecorationLine !== 'none').map((n) => n.textContent.trim())];
        });
        seen[0].forEach((size) => sizes.add(size));
        lined.push(...seen[1].map((text) => path + text));
        await close();
      }
      check(sizes.size === 1, `one section title size at ${width}px`, [...sizes].join(' '));
      check(!lined.length, `arrow links have no underline at ${width}px`, [...new Set(lined)].slice(0, 6).join(', '));
    }
  },
  async 'programme reads down the left column first'() {
    const { page, close } = await open('/1151/', { width: 1440, height: 900 });
    const order = await page.locator('#panel-nycu .concert-program').evaluateAll((lists) => lists.map((list) => { const rows = [...list.children].map((li) => li.getBoundingClientRect()); const half = Math.ceil(rows.length / 2); return rows.every((r, i) => i === 0 || (i === half ? r.left > rows[0].left && Math.abs(r.top - rows[0].top) < 1 : r.top > rows[i - 1].top)); }));
    check(order.length > 1 && order.every(Boolean), 'programme order', order.join());
    await close();
  },
  async 'donation cards line up and long paragraphs fill their lines'() {
    const { page, close } = await open('/donate/', { width: 1440, height: 900 });
    const tops = await page.locator('.donate-card > h3').evaluateAll((nodes) => nodes.map((n) => [Math.round(n.getBoundingClientRect().top), Math.round(n.getBoundingClientRect().left - n.parentElement.getBoundingClientRect().left)].join('/')));
    check(tops.length === 2 && tops[0] === tops[1], 'donation card titles line up', tops.join(' '));
    for (const width of [390, 820, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      const short = await page.evaluate(() => { const p = document.querySelector('.page-lede'), range = document.createRange(); range.selectNodeContents(p); const lines = [...range.getClientRects()].map((r) => r.width); const size = parseFloat(getComputedStyle(p).fontSize); return lines.slice(0, -1).filter((w) => p.clientWidth - w > size * 3.2).length; });
      check(short === 0, `lede lines are full at ${width}px`, String(short));
    }
    await close();
  },
  async 'button arrows follow the text at large sizes'() {
    for (const [width, size] of [[360, 22], [320, 32]]) for (const path of ['/participate/', '/discord/', '/donate/']) {
      const { page, close } = await open(path, { width });
      await page.evaluate((px) => { document.documentElement.style.fontSize = `${px}px`; window.dispatchEvent(new Event('resize')); }, size);
      await page.waitForTimeout(300);
      const bad = await page.locator('main .btn:visible').evaluateAll((nodes) => nodes.flatMap((node) => {
        const arrow = node.querySelector(':scope > span[aria-hidden]');
        if (!arrow || !/[→↗]/.test(arrow.textContent)) return [];
        const range = document.createRange(); range.setStart(node, 0); range.setEndBefore(arrow);
        const words = [...range.getClientRects()].filter((r) => r.width > 1), last = words.at(-1), mark = arrow.getBoundingClientRect(), box = node.getBoundingClientRect();
        const lines = new Set(words.map((r) => Math.round(r.top / 8))).size, middle = (Math.min(...words.map((r) => r.top)) + Math.max(...words.map((r) => r.bottom))) / 2;
        return mark.left - last.right > size() || Math.abs(mark.top - last.top) > size() * 0.6 || Math.abs(middle - (box.top + box.height / 2)) > size() * 0.35 || lines > 3 ? [node.textContent.trim().replace(/\s+/g, ' ')] : [];
        function size() { return parseFloat(getComputedStyle(node).fontSize); }
      }));
      check(!bad.length, `button arrows ${path} ${width}px ${size}px text`, bad.join(', '));
      await close();
    }
  },
  async 'footer links stay on one line on phones'() {
    const { page, close } = await open('/about/', { width: 390 });
    const tall = await page.locator('.footer-links a').evaluateAll((nodes) => nodes.filter((n) => n.querySelector('span').getClientRects().length > 1 || n.offsetHeight > 46).map((n) => n.textContent.trim()));
    check(!tall.length, 'footer links', tall.join(', '));
    await close();
  },
  async 'concert first screen says what the dates open'() {
    for (const [width, size] of [[1440, 16], [820, 16], [390, 16], [320, 16], [360, 24], [320, 32]]) {
      const { page, close } = await open('/1151/', { width, height: 900 });
      await page.evaluate((px) => { document.documentElement.style.fontSize = `${px}px`; }, size);
      await page.waitForTimeout(200);
      const bad = await page.evaluate(() => {
        const rows = (node) => { const range = document.createRange(); range.selectNodeContents(node); return new Set([...range.getClientRects()].filter((r) => r.width > 1).map((r) => Math.round(r.top / 10))).size; };
        const one = [...document.querySelectorAll('.concert-hero__cta time, .concert-hero__act, .concert-hero__venue, .concert-hero__go')].filter((n) => n.offsetParent && rows(n) !== 1).map((n) => n.textContent);
        const links = [...document.querySelectorAll('.concert-links a')].filter((n) => n.offsetHeight < 44 || n.offsetHeight > 70 || n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent.trim());
        return [...one, ...links, document.documentElement.scrollWidth > innerWidth ? 'overflow' : ''].filter(Boolean);
      });
      check(!bad.length, `concert first screen ${width}px, ${size}px text`, bad.join(', '));
      await close();
    }
  },
  async 'key records are named for screen readers'() {
    const { page, close } = await open('/chronology/');
    const seen = await page.evaluate(() => { const items = [...document.querySelectorAll('.chronology-item')]; return [items.filter((n) => n.matches('.is-key')).length, items.filter((n) => /重要紀事/.test(n.textContent) !== n.matches('.is-key')).length]; });
    check(seen[0] > 0 && seen[1] === 0, 'key record label', seen.join(' '));
    await close();
  },
  async 'phone menu closes as one piece'() {
    const { page, close } = await open('/', { width: 390, motion: 'no-preference' });
    await page.click('#nav-toggle');
    await page.waitForTimeout(350);
    const seen = await page.evaluate(() => { const nav = document.querySelector('#site-nav'); document.querySelector('#nav-toggle').click(); const run = nav.getAnimations({ subtree: true }); run.forEach((a) => { a.pause(); a.currentTime = 70; }); const s = getComputedStyle(nav); return [Number(s.opacity), s.clipPath, getComputedStyle(nav.querySelector('ul')).opacity]; });
    check(seen[0] === 1 && /[1-9]/.test(seen[1]) && seen[2] === '1', 'menu and its text close together', seen.join(' '));
    await close();
  },
  async 'decade menu shows the chosen decade'() {
    const { page, close } = await open('/chronology/', { width: 390 });
    for (const [width, size] of [[390, 16], [320, 16], [320, 32]]) {
      await page.setViewportSize({ width, height: 844 });
      await page.evaluate((px) => { document.documentElement.style.fontSize = `${px}px`; window.dispatchEvent(new Event('resize')); }, size);
      await page.waitForTimeout(250);
      const more = page.locator('[data-chronology-more]');
      if (await more.isVisible() && await more.getAttribute('aria-expanded') === 'false') await more.click();
      const room = await page.locator('[data-chronology-jump] select').evaluate((node) => { const s = getComputedStyle(node), pen = document.createElement('canvas').getContext('2d'); pen.font = s.font; return [node.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight), pen.measureText('2020 年代').width].map(Math.round); });
      check(room[0] >= room[1], `decade menu text ${width}px, ${size}px text`, room.join(' < '));
    }
    await close();
  },
  async 'forced colours keep the current page and the decade menu'() {
    const { page, close } = await open('/participate/', { width: 390 });
    await page.emulateMedia({ forcedColors: 'active' });
    check(await page.locator('.header-join').evaluate((n) => getComputedStyle(n).textDecorationLine) === 'underline', 'join button marks the current page in forced colours');
    await page.goto(base + '/chronology/');
    check(await page.locator('[data-chronology-jump] select').evaluate((n) => getComputedStyle(n).appearance) === 'auto', 'native select in forced colours');
    await close();
  },
  async 'long answers show there is more below'() {
    const { page, close } = await open('/', { width: 390, height: 500 });
    await page.click('#nav-toggle');
    await page.click('#site-nav [data-agent-open]');
    await page.locator('deep-chat:not([hidden])').waitFor();
    await page.locator('[data-agent-question]').first().click();
    await page.locator('#website-agent-sources a').first().waitFor({ timeout: 5000 });
    await page.evaluate(() => document.querySelector('deep-chat').submitUserMessage({ text: '再說一次' }));
    await page.waitForTimeout(900);
    const read = (top) => page.evaluate(async (y) => { const thread = document.querySelector('deep-chat').shadowRoot.querySelector('#messages'); thread.scrollTop = y; await new Promise((done) => setTimeout(done, 150)); return [thread.hasAttribute('data-more'), thread.scrollHeight > thread.clientHeight + 8]; }, top);
    const start = await read(0), end = await read(99999);
    check(start[1] && start[0] && !end[0], 'chat scroll hint', `${start} ${end}`);
    await close();
  },
  async 'control borders stand out from every background'() {
    for (const theme of ['light', 'dark']) {
      const { page, close } = await open('/chronology/', { theme });
      const low = await page.evaluate(() => {
        const pen = document.createElement('canvas').getContext('2d'), root = getComputedStyle(document.documentElement);
        const light = (name) => { pen.fillStyle = root.getPropertyValue(name).trim(); pen.fillRect(0, 0, 1, 1); const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
        return ['--bg', '--surface', '--surface-2'].flatMap((name) => { const [a, b] = [light('--line-strong'), light(name)].sort((x, y) => y - x), ratio = (a + 0.05) / (b + 0.05); return ratio < 3 ? [`${name} ${ratio.toFixed(2)}`] : []; });
      });
      check(!low.length, `control borders, ${theme}`, low.join(' '));
      await close();
    }
  },
  async 'class time stays whole on narrow phones'() {
    for (const width of [320, 340, 360, 390]) {
      const { page, close } = await open('/participate/', { width });
      const seen = await page.evaluate(() => {
        const node = document.querySelector('.join-path dd strong'), walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), tops = [];
        while (walker.nextNode()) [...walker.currentNode.data].forEach((char, i) => { const range = document.createRange(); range.setStart(walker.currentNode, i); range.setEnd(walker.currentNode, i + 1); const r = range.getBoundingClientRect(); if (r.width) tops.push([char, Math.round(r.top)]); });
        const lead = tops.filter(([char], i) => i && tops[i][1] > tops[i - 1][1] + 4 && /[，。、]/.test(char)).length;
        const tall = [...document.querySelectorAll('.participate-jump .btn')].filter((n) => n.offsetParent && n.offsetHeight > 50).length;
        return [lead, tall, document.documentElement.scrollWidth - innerWidth];
      });
      check(seen.every((n) => n <= 0), `class time and shortcuts at ${width}px`, seen.join(' '));
      await close();
    }
  },
  async 'links that leave the site carry the outward arrow'() {
    for (const path of ['/', '/about/', '/donate/', '/participate/', '/discord/', '/finance/', '/site-guide/', '/chronology/', '/1151/']) {
      const { page, close } = await open(path, { width: 1440, height: 900 });
      const wrong = await page.locator('main a').evaluateAll((nodes) => nodes.filter((n) => n.offsetParent).filter((n) => { const out = new URL(n.href).origin !== location.origin && /^http/.test(n.href), text = (n.textContent.trim() + getComputedStyle(n, '::after').content.replace(/^none$|^normal$|"/g, '')).trim(); return (out && /→$/.test(text)) || (!out && /↗$/.test(text) && !/\/join\/$/.test(n.pathname)); }).map((n) => n.textContent.trim()));
      check(!wrong.length, `arrows on ${path}`, wrong.join(', '));
      await close();
    }
  },
  async 'donation form opens below both cards on desktop'() {
    for (const embed of ['normal', 'error']) {
      const { page, close } = await open('/donate/', { width: 1440, height: 1000, data: embed });
      const read = () => page.evaluate(() => { const box = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left, r.right, r.height].map(Math.round).join(); }; return [box('#donate-form'), box('#donate-instruments')].join(' '); });
      const before = await read();
      await page.locator('[data-donate-inline] summary').click();
      if (embed === 'error') await page.locator('.donate-embed .embed-failed').waitFor({ state: 'visible' });
      await page.waitForTimeout(500);
      const after = await read();
      const [cards, form, next, wide] = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(); return [Math.max(r('#donate-form').bottom, r('#donate-instruments').bottom), r('.donate-embed').top, r('#donate-partners').top - r('.donate-embed').bottom, r('.donate-embed').width - r('.donate-cards').width]; });
      check(before === after && form >= cards && next >= 0 && Math.abs(wide) < 2, `donation form below the cards, ${embed}`, [before, after, cards, form, next, wide].join(' | '));
      await close();
    }
  },
  async 'update cards lead with the title'() {
    for (const [width, size] of [[1440, 16], [390, 16], [320, 16], [320, 32]]) {
      const { page, close } = await open('/', { width });
      await page.evaluate((px) => { document.documentElement.style.fontSize = `${px}px`; window.dispatchEvent(new Event('resize')); }, size);
      await page.waitForTimeout(300);
      const bad = await page.locator('#observe-update-track > li:not([data-strip-copy])').evaluateAll((items) => items.filter((li) => { const em = parseFloat(getComputedStyle(document.documentElement).fontSize), title = li.querySelector('.observe-update-title'), date = li.querySelector('.observe-update-date'); return title.clientWidth < em * 5 || date.getClientRects().length > 1 || date.offsetHeight > em * 1.8; }).length);
      const total = await page.locator('#observe-update-track > li:not([data-strip-copy])').count();
      check(total === 3 && bad === 0, `update cards ${width}px, ${size}px text`, `${bad}/${total}`);
      await close();
    }
  },
  async 'concert section labels share a baseline'() {
    const { page, close } = await open('/1151/#shows', { width: 390 });
    const tops = await page.locator('.concert-nav a:not(:last-child)').evaluateAll((nodes) => nodes.map((n) => { const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT), range = document.createRange(); let last; while (walker.nextNode()) { range.selectNodeContents(walker.currentNode); const r = range.getBoundingClientRect(); if (r.width > 1) last = r.top; } return Math.round(last * 2) / 2; }));
    check(new Set(tops).size === 1, 'concert labels', tops.join(' '));
    await close();
  },
  async 'long credits fold on phones and stay open on desktop'() {
    const phone = await open('/1151/', { width: 390 });
    const read = (page) => page.evaluate(() => { const folds = [...document.querySelectorAll('.concert-fold')]; return [folds.length, folds.filter((n) => n.open).length, Math.round(document.querySelector('#credits').offsetHeight)]; });
    const closed = await read(phone.page);
    await phone.page.locator('.concert-fold > summary').nth(1).click();
    check(await phone.page.locator('#performers li').first().isVisible(), 'credits open on tap');
    await phone.page.setViewportSize({ width: 1024, height: 900 });
    await phone.page.waitForTimeout(200);
    const wide = await read(phone.page);
    check(closed[0] === 3 && closed[1] === 0 && wide[1] === 3, 'credits fold', `${closed} | ${wide}`);
    const keys = await phone.page.evaluate(() => { const summary = document.querySelector('.concert-fold > summary'); summary.focus(); const focused = document.activeElement === summary; summary.click(); return [summary.tabIndex, summary.parentElement.open, focused]; });
    check(keys[0] === -1 && keys[1], 'credits cannot be folded away on desktop', keys.join(' '));
    await phone.close();
    const linked = await open('/1151/#performers', { width: 390 });
    check(await linked.page.locator('#performers li').first().isVisible(), 'credits open from a link');
    await linked.close();
  },
  async 'player window opens at once and then loads the video'() {
    const { page, close } = await open('/1151/', { width: 390 });
    const seen = await page.evaluate(async () => { const link = document.querySelector('.concert-program__listen'); link.click(); const dialog = document.querySelector('.concert-video-dialog'); const first = [dialog.open, dialog.querySelectorAll('iframe').length, dialog.querySelector('h2').textContent.length > 0]; await new Promise((done) => setTimeout(done, 300)); return [...first, dialog.querySelectorAll('iframe').length]; });
    check(String(seen) === 'true,0,true,1', 'player opens first', String(seen));
    await page.keyboard.press('Escape');
    const heights = await page.evaluate(async () => { const dialog = document.querySelector('.concert-video-dialog'), out = []; const read = () => out.push(dialog.offsetHeight); document.querySelector('.concert-program__listen').click(); read(); await new Promise((done) => setTimeout(done, 400)); read(); dialog.querySelector('.concert-video-dialog__step[data-step="1"]').click(); read(); await new Promise((done) => setTimeout(done, 400)); read(); return out; });
    check(new Set(heights).size === 1 && heights[0] > 250, 'player window keeps its size while loading', heights.join(' '));
    await page.evaluate(() => { document.querySelector('.concert-video-dialog__step[data-step="1"]').click(); document.querySelector('.concert-video-dialog__close').click(); });
    await page.waitForTimeout(300);
    check(await page.locator('.concert-video-dialog iframe').count() === 0, 'a closed player loads nothing');
    await close();
  },
  async 'a failed timeline refresh does not look like a key record'() {
    const { page, close } = await open('/chronology/', { data: 'error' });
    const dot = await page.locator('[data-sheet-status]').evaluate((n) => [n.dataset.sheetReason, getComputedStyle(n.querySelector('.data-status-dot'), '::before').content]);
    check(dot[0] === 'stale' || dot[1].includes('!'), 'timeline status mark', dot.join(' '));
    await close();
  },
  async 'filtering brings the results into view'() {
    for (const [width, height] of [[390, 844], [320, 568], [1440, 900]]) for (const how of ['filter', 'search']) {
      const { page, close } = await open('/chronology/', { width, height });
      if (how === 'filter') await page.click('[data-kind="contest"]');
      else await page.locator('[data-chronology-search]').pressSequentially('四重奏');
      await page.waitForTimeout(500);
      const seen = await page.evaluate(() => { const row = document.querySelector('.chronology-item:not([hidden])').getBoundingClientRect(), box = document.querySelector('.chronology-search').getBoundingClientRect(), bar = document.querySelector('.site-header').getBoundingClientRect().bottom; return [Math.round(row.top), box.top >= bar, innerHeight]; });
      check(seen[0] < seen[2] - 60 && seen[1], `results after ${how}, ${width}x${height}`, seen.join(' '));
      await close();
    }
  },
  async 'home cover shows the whole group and stays clear of the text'() {
    for (const [width, height] of [[2560, 1440], [1920, 1080], [1440, 900], [1366, 768], [1024, 768], [820, 1180], [390, 844], [320, 568]]) {
      const { page, close } = await open('/', { width, height });
      const seen = await page.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect(), photo = box('.hero-photo img'), copy = box('.hero-copy'), img = document.querySelector('.hero-photo img');
        // The people fill 7–96 % of the width and 8–99 % of the height of the uncropped photo.
        return { whole: Math.abs(photo.width / photo.height - img.naturalWidth / img.naturalHeight) < 0.02 && photo.left >= -1 && photo.right <= innerWidth + 1, clear: copy.right <= photo.left + 1 || copy.bottom <= photo.top + 1, loaded: img.naturalWidth > 0, seen: Math.round((Math.min(innerHeight, photo.bottom) - photo.top) / photo.height * 100), spill: document.documentElement.scrollWidth - innerWidth };
      });
      check(seen.whole && seen.clear && seen.loaded && seen.spill <= 0 && (width < 600 || seen.seen >= 95), `home cover ${width}x${height}`, JSON.stringify(seen));
      await close();
    }
  },
  async 'the calendar fold names the held events it contains'() {
    for (const [width, size] of [[1440, 16], [390, 16], [320, 16], [320, 32]]) {
      const { page, close } = await open('/', { width, height: 844 });
      await page.evaluate((px) => { document.documentElement.style.fontSize = `${px}px`; window.dispatchEvent(new Event('resize')); }, size);
      await page.waitForTimeout(250);
      const button = page.locator('[data-agenda-full] > summary'), closed = await button.innerText();
      await button.click();
      const seen = await page.evaluate(() => [document.querySelectorAll('.agenda-months li').length, document.querySelector('.agenda-held').offsetHeight > 0, document.querySelector('[data-calendar-embed]').offsetHeight > 0, document.documentElement.scrollWidth - innerWidth]);
      const box = await button.boundingBox();
      check(/行事曆與已辦活動/.test(closed) && /收合行事曆與已辦活動/.test(await button.innerText()) && seen[0] > 5 && seen[1] && seen[2] && seen[3] <= 0 && box.x >= 0 && box.x + box.width <= width && box.height >= 44, `calendar and held events, ${width}px, ${size}px text`, `${closed} ${seen} ${JSON.stringify(box)}`);
      await close();
    }
  },
  async 'old links still land below the header'() {
    for (const path of ['/#join', '/#calendar', '/#updates', '/#recent-videos', '/about/#join', '/about/#support', '/about/#about-social', '/about/#videos', '/donate/#donate-form', '/donate/#donate-finance']) {
      const { page, close } = await open(path, { width: 390, height: 844 });
      await page.waitForTimeout(300);
      const seen = await page.evaluate(() => { const r = document.querySelector(location.hash).getBoundingClientRect(); return [Math.round(r.top), Math.round(document.querySelector('.site-header').getBoundingClientRect().bottom)]; });
      check(seen[0] >= seen[1] - 1 && seen[0] < 844, `anchor ${path}`, seen.join(' '));
      await close();
    }
  },
  async 'home stays short: one join button up front, three events, three posts'() {
    for (const width of [390, 1440]) {
      const { page, close } = await open('/', { width, height: 900 });
      const seen = await page.evaluate(() => ({ events: document.querySelectorAll('[data-agenda-item]:not([hidden])').length, posts: document.querySelectorAll('#observe-update-track > li').length, headings: [...document.querySelectorAll('main h2')].filter((n) => n.offsetParent).length, joins: [...document.querySelectorAll('.header-join, .hero .btn')].filter((n) => n.offsetParent).length, height: document.documentElement.scrollHeight }));
      check(seen.events <= 3 && seen.posts === 3 && seen.headings === 2 && seen.joins === (width < 960 ? 1 : 2) && seen.height < (width < 960 ? 3000 : 2000), `short home ${width}px`, JSON.stringify(seen));
      for (const id of ['calendar', 'join', 'updates', 'recent-videos']) check(await page.locator('#' + id).count() === 1, `home keeps #${id}`);
      await close();
    }
  },
  async 'copy buttons confirm in text'() {
    const donate = await open('/donate/');
    await donate.page.bringToFront();
    await donate.page.locator('[data-copy-email]').first().click();
    const status = donate.page.locator('.donate-contact__status').first();
    await donate.page.waitForTimeout(200);
    check((await status.textContent()) === '已複製信箱' && (await donate.page.locator('[data-copy-email]').first().innerText()).includes('已複製'), 'copy email');
    await donate.close();
    const discord = await open('/discord/');
    await discord.page.bringToFront();
    await discord.page.click('[data-copy-invite]');
    await discord.page.waitForTimeout(200);
    check((await discord.page.locator('main').innerText()).includes('已複製'), 'copy invite');
    await discord.close();
  },
  async 'concert: song jump, cast and player stay apart, header folds away'() {
    const { page, close } = await open('/1151/#show-nycu', { width: 390, height: 844 });
    const bar = () => page.evaluate(() => Math.max(0, ...[...document.querySelectorAll('.site-header, .concert-nav')].map((n) => n.getBoundingClientRect().bottom)));
    await page.locator('#panel-nycu .concert-program__jump').click();
    await page.waitForTimeout(400);
    const top = await page.locator('#song-nycu-19').evaluate((n) => n.getBoundingClientRect().top);
    check(top >= await bar() && top < 844, 'finale jump lands below the bars', String(Math.round(top)));
    const cast = page.locator('#panel-nycu .concert-cast').nth(3);
    await cast.locator('summary').focus();
    await page.keyboard.press('Enter');
    check(await cast.evaluate((n) => n.open) && !(await page.locator('.concert-video-dialog').isVisible()), 'cast opens without playing');
    const cover = page.locator('#panel-nycu .concert-program__listen').nth(3);
    await cover.focus();
    await page.keyboard.press('Enter');
    await page.locator('.concert-video-dialog').waitFor();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    check(await cover.evaluate((n) => n === document.activeElement), 'player returns focus to the song');
    // The section bar stays put for a moment after a jump; wait that out before reading on.
    await page.evaluate(() => { document.activeElement.blur(); scrollTo({ top: 1200, behavior: 'instant' }); });
    await page.waitForTimeout(1600);
    await page.evaluate(() => scrollBy({ top: 60, behavior: 'instant' }));
    await page.waitForTimeout(300);
    check(await bar() > 80, 'a layout shift does not fold the section bar');
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, 300);
    await page.waitForTimeout(400);
    const down = await bar();
    await page.mouse.wheel(0, -150);
    await page.waitForTimeout(300);
    check(down < 70 && await bar() > 80, 'phone section bar folds down and comes back', `${Math.round(down)} ${Math.round(await bar())}`);
    await close();
  },
  async 'concert: show tabs by keyboard, video steps, close'() {
    const { page, close } = await open('/1151/', { width: 1440, height: 900 });
    await page.locator('#tab-nycu').focus();
    await page.keyboard.press('ArrowRight');
    check(await page.locator('#panel-nthu').isVisible() && !(await page.locator('#panel-nycu').isVisible()), 'concert tabs');
    await page.locator('#panel-nthu .concert-program__listen').first().click();
    const heading = page.locator('.concert-video-dialog h2');
    const before = await heading.innerText();
    await page.locator('.concert-video-dialog__step[data-step="1"]').click();
    check(before !== await heading.innerText(), 'concert next song');
    // The player frame may hold focus, so close with the button.
    await page.locator('.concert-video-dialog__close').click();
    await page.waitForTimeout(250);
    check(await page.locator('.concert-video-dialog iframe').count() === 0, 'concert video stops on close');
    await close();
  },
  async 'guestbook: sends, keeps text on failure, retries loading'() {
    const fill = async (page) => { await page.fill('[name=name]', '測試訪客'); await page.fill('[name=text]', '謝謝大家的演出！'); await page.click('.concert-guestbook__form button[type=submit]'); await page.waitForTimeout(500); };
    const good = await open('/1151/');
    await fill(good.page);
    check(await good.page.inputValue('[name=text]') === '', 'guestbook sent clears the form');
    await good.close();
    const bad = await open('/1151/', { submit: 'error' });
    await fill(bad.page);
    check(await bad.page.inputValue('[name=text]') === '謝謝大家的演出！', 'guestbook failure keeps the text');
    await bad.close();
  },
  async 'screen: number keys mark a song, 0 clears it'() {
    const { page, close } = await open('/p/screen/', { width: 1920, height: 1080 });
    await page.keyboard.press('3');
    const marked = await page.locator('[data-program-item].is-current').getAttribute('data-program-item');
    await page.keyboard.press('0');
    check(marked === '3' && await page.locator('[data-program-item].is-current').count() === 0, 'screen song keys', marked);
    await close();
  },
};

// ONLY=regex runs just the matching flows while working on one of them.
const only = process.env.ONLY && new RegExp(process.env.ONLY);
const jobs = process.env.ONLY === 'overlaps' ? PAGES.flatMap((path) => [320, 390, 820, 1440].map((width) => () => overlaps(path, width))) : only ? Object.entries(flows).filter(([name]) => only.test(name)).map(([name, run]) => () => run().catch((error) => failures.push(`${name} — ${error.message.split('\n')[0]}`))) : [
  ...PAGES.map((path) => () => layout(path)),
  ...PAGES.flatMap((path) => [320, 390, 820, 1440].map((width) => () => overlaps(path, width))),
  ...PAGES.flatMap((path) => ['light', 'dark'].map((theme) => () => axe(path, theme))),
  ...Object.entries(flows).map(([name, run]) => () => run().catch((error) => failures.push(`${name} — ${error.message.split('\n')[0]}`))),
];
await Promise.all(Array.from({ length: Math.max(1, Number.parseInt(process.env.WORKERS, 10) || 8) }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await job().catch((error) => failures.push(error.message.split('\n')[0])); }));
await browser.close();
console.log(`${passed} passed, ${failures.length} failed`);
for (const failure of failures) console.log(' ✗', failure);
process.exit(failures.length ? 1 : 0);
