// Every page at 320 px wide with text at 200 %: shoot it, and list what breaks.
//   node large-text.mjs BASE_URL OUT_DIR
// Checks horizontal page scroll, text cut off by its box, words squeezed into a
// one-character column, and how much of the screen sticky bars take.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { installRoutes } from './mocks.mjs';
import { NOW } from './states.mjs';

const [base, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const PAGES = ['/', '/about/', '/chronology/', '/participate/', '/donate/', '/finance/', '/site-guide/', '/discord/', '/join/', '/1151/', '/no-such-page/'];
const browser = await chromium.launch();
let failed = 0;
async function check(path) {
  const context = await browser.newContext({ viewport: { width: 320, height: 700 }, locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce', hasTouch: true });
  await installRoutes(context, base, { data: 'normal', agent: 'ok', submit: 'ok' });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date(NOW));
  // As if the visitor's browser default were 32 px: set before the page's own scripts run.
  await page.addInitScript(() => { const style = document.createElement('style'); style.textContent = 'html { font-size: 200% !important; }'; const add = () => (document.head || document.documentElement).append(style); if (document.documentElement) add(); else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); add(); } }).observe(document, { childList: true }); });
  await page.goto(base + path, { waitUntil: 'load' });
  await page.waitForTimeout(700);
  const report = await page.evaluate(async () => {
    window.scrollTo({ top: 900, behavior: 'instant' });
    await new Promise((done) => setTimeout(done, 200));
    const visible = (node) => { const s = getComputedStyle(node); if (node.closest('.observe-status:not([data-observe-mode="fallback"])')) return false; const r = node.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 2 && r.height > 2 && !node.closest('.sr-only, [hidden], [aria-hidden="true"], dialog:not([open]), details:not([open]) > :not(summary), [data-strip-copy], .portal-qr-frame'); };
    // Only bars that are actually stuck cover the page; one still in its normal place does not.
    const bars = [...document.querySelectorAll('body *')].filter((n) => ['sticky', 'fixed'].includes(getComputedStyle(n).position) && visible(n)).filter((n) => getComputedStyle(n).position === 'fixed' || Math.abs(n.getBoundingClientRect().top - (parseFloat(getComputedStyle(n).top) || 0)) < 2).map((n) => n.getBoundingClientRect()).filter((r) => r.top < 200 && r.bottom > 0 && r.top >= -1);
    const cut = [], thin = [];
    for (const node of document.querySelectorAll('body *')) {
      if (!visible(node) || ![...node.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim().length > 3)) continue;
      const style = getComputedStyle(node), name = `${node.tagName.toLowerCase()}.${node.className || node.id}`.slice(0, 60);
      if (style.overflowX !== 'visible' && node.scrollWidth > node.clientWidth + 2) cut.push(name);
      const rect = node.getBoundingClientRect();
      if (style.display !== 'inline' && node.clientWidth && node.clientWidth < parseFloat(style.fontSize) * 2.4 && rect.height > rect.width * 2) thin.push(name);
      let box = node.parentElement;
      if (rect.right > 321 && !node.closest('.thumbnail-strip, .concert-collage, .calendar-fallback, details:not([open])')) cut.push(`${name} → ${Math.round(rect.right)}px`);
      void box;
    }
    return { overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, sticky: Math.round(Math.max(0, ...bars.map((r) => r.bottom))), cut: [...new Set(cut)].slice(0, 8), thin: [...new Set(thin)].slice(0, 8) };
  });
  const bad = report.overflow > 0 || report.sticky > 100 || report.cut.length || report.thin.length;
  if (bad) failed += 1;
  console.log(bad ? '✗' : 'ok', path, bad ? JSON.stringify(report) : `sticky ${report.sticky}px`);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  const height = Math.min(await page.evaluate(() => document.documentElement.scrollHeight), 3000);
  await page.setViewportSize({ width: 320, height });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/${path.replaceAll('/', '') || 'home'}.png` });
  await context.close();
}
const jobs = [...PAGES];
await Promise.all(Array.from({ length: 4 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) await check(job); }));
await browser.close();
process.exit(failed ? 1 : 0);
