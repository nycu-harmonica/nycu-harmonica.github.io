// Photograph every state in states.mjs against the frozen fixtures.
//   node capture.mjs BASE_URL OUT_DIR [id-filter]
// One browser, WORKERS isolated contexts; external requests go to mocks.mjs.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installRoutes } from './mocks.mjs';
import { SIZES, STATES, NOW } from './states.mjs';

const [base, out, filter = ''] = process.argv.slice(2);
const WORKERS = Math.max(1, Number.parseInt(process.env.WORKERS, 10) || 8);

async function settle(page) {
  // Visit the whole page once so lazy images and frames load.
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 700) {
      window.scrollTo({ top: y, behavior: 'instant' });
      await new Promise((done) => setTimeout(done, 40));
    }
    await Promise.all([...document.images].filter((img) => !img.complete).map((img) => new Promise((done) => { img.onload = img.onerror = done; setTimeout(done, 2500); })));
    window.scrollTo({ top: 0, behavior: 'instant' });
  });
}

async function shoot(page, file, size, { anchor, viewportOnly }) {
  const topOf = () => page.evaluate((selector) => {
    const node = selector && document.querySelector(selector);
    if (!node) return 0;
    const header = document.querySelector('.site-header');
    const sticky = header && ['sticky', 'fixed'].includes(getComputedStyle(header).position) ? header.offsetHeight : 0;
    return Math.round(Math.max(0, node.getBoundingClientRect().top + window.scrollY - 16 - sticky));
  }, anchor);
  if (!viewportOnly) {
    // Full-page captures drop iframe paint below the first screen, so grow the
    // viewport to the shot height instead.
    const full = await page.evaluate(() => document.documentElement.scrollHeight);
    const wanted = Math.min(full - await topOf(), size.maxHeight);
    await page.setViewportSize({ width: size.width, height: Math.max(size.height, wanted) });
  }
  const calendar = await page.locator('[data-calendar-embed]').count();
  await page.waitForTimeout(calendar ? 1700 : 500);
  await page.evaluate((top) => window.scrollTo({ top, behavior: 'instant' }), await topOf());
  await page.waitForTimeout(400);
  await page.screenshot({ path: file });
}

async function capture(browser, state, sizeName) {
  const size = SIZES[sizeName];
  const context = await browser.newContext({
    viewport: { width: size.width, height: size.height }, deviceScaleFactor: size.deviceScaleFactor,
    isMobile: !!size.isMobile, hasTouch: !!size.hasTouch, locale: 'zh-TW', timezoneId: 'Asia/Taipei',
    colorScheme: state.theme, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'],
  });
  const problems = [];
  try {
    await installRoutes(context, base, state);
    const page = await context.newPage();
    page.on('pageerror', (error) => problems.push(`pageerror: ${error.message.split('\n')[0]}`));
    // The concert collage scatters photos at random; pin it so shots compare.
    await page.addInitScript(() => { let seed = 7; Math.random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; });
    if (size.textScale) await page.addInitScript((scale) => {
      const style = document.createElement('style');
      style.textContent = `html { font-size: ${scale}% !important; }`;
      new MutationObserver((_, observer) => { if (document.documentElement) { observer.disconnect(); document.documentElement.append(style); } }).observe(document, { childList: true });
    }, size.textScale);
    await page.clock.setFixedTime(new Date(NOW));
    const loading = state.data === 'loading';
    await page.goto(base + state.path, { waitUntil: loading ? 'domcontentloaded' : 'load', timeout: 30000 }).catch((error) => problems.push(error.message.split('\n')[0]));
    await page.waitForTimeout(600);
    // The calendar gives up after 4.5 s in view, so loading shots skip the tour.
    if (!state.steps && !loading) await settle(page);
    for (const [action, selector, value] of state.steps || []) {
      if (action === 'tour') { if (!loading) await settle(page); continue; }
      if (action === 'pause') { await page.waitForTimeout(value); continue; }
      const target = page.locator(selector).first();
      if (action === 'clickIfVisible' && await target.count() && !(await page.locator('dialog[open]').count())) {
        // On an overflowing page a fixed button can sit outside the visible screen until the
        // visitor pans. Note that, then press the same button so the opened state still compares.
        await target.click({ timeout: 5000 }).catch(async () => {
          problems.push(`${selector} is outside the visible screen; pressed by script`);
          await target.evaluate((node) => node.click());
        });
      }
      if (action === 'click') {
        // A control that cannot be reached is a finding: note it and shoot what the visitor sees.
        const reached = await target.click({ timeout: 5000 }).then(() => true, () => false);
        if (!reached) { problems.push(`could not click ${selector}`); break; }
      }
      if (action === 'fill') await target.fill(value, { timeout: 5000 });
      if (action === 'wait') await target.waitFor({ timeout: 8000 });
      await page.waitForTimeout(250);
    }
    // Calendar fallback copy appears 4.5 s after the frame scrolls into view.
    if (state.data === 'error' && state.path === '/') await page.waitForTimeout(4700);
    await shoot(page, `${out}/${state.id}_${sizeName}.png`, size, state);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    if (overflow > 0) problems.push(`horizontal overflow ${overflow}px`);
  } catch (error) {
    problems.push(`FAILED ${error.message.split('\n')[0]}`);
  }
  await context.close();
  return problems;
}

mkdirSync(out, { recursive: true });
const jobs = STATES.filter((s) => new RegExp(filter).test(s.id)).flatMap((s) => s.sizes.map((size) => [s, size]));
const total = jobs.length;
const browser = await chromium.launch();
const report = {};
await Promise.all(Array.from({ length: WORKERS }, async () => {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const problems = await capture(browser, ...job);
    if (problems.length) report[`${job[0].id}_${job[1]}`] = problems;
  }
}));
await browser.close();
if (!filter) writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 2));
console.log(`${total} shots`, JSON.stringify(report, null, 1));
