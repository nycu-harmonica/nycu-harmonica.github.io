// Compare site versions on the same real tasks: taps, and how far the visitor scrolls.
//   node tasks.mjs NAME=http://127.0.0.1:PORT ...
// A step is a selector to tap, or a selector prefixed with "see:" that has to be on
// screen; the distance scrolled to bring it there is counted in screens.
import { chromium } from 'playwright';
import { installRoutes } from './mocks.mjs';
import { NOW } from './states.mjs';

const sites = process.argv.slice(2).map((arg) => arg.split(/=(.*)/).slice(0, 2));
const menu = '#nav-toggle:visible';
// Each task lists the shortest route a visitor could take; the first that works is used.
// "no such route" means this version has none of the listed routes, not that it is broken.
const TASKS = {
  '查到社課幾點、在哪裡': [['see:text=/19:00/']],
  '找到入社表單': [['.header-join:visible', 'see:a[href*="/join/"]:visible'], ['.header-donate[href*="participate"]:visible', 'see:a[href*="/join/"]:visible'], ['.hero a[href*="participate"]:visible', 'see:a[href*="/join/"]:visible']],
  '看下一個可以參加的活動': [['see:text=/Dr. Blue/']],
  '從首頁找到邀演聯絡方式': [['#site-nav a[href*="about/#join"]:visible', 'see:main a[href^="mailto:"]:visible'], [menu, '#site-nav a[href*="about/#join"]:visible', 'see:main a[href^="mailto:"]:visible']],
  '看上一場演出的節目單': [['#site-nav a[href$="/1151/"]:visible', 'see:.concert-program__listen'], [menu, '#site-nav a[href$="/1151/"]:visible', 'see:.concert-program__listen'], ['.home-concert a:visible', 'see:.concert-program__listen']],
  '找到 1990 年代的紀錄': [['#site-nav a[href$="/chronology/"]:visible', '[data-chronology-decades] a[href="#decade-1990"]:visible'], [menu, '#site-nav a[href$="/chronology/"]:visible', '[data-chronology-decades] a[href="#decade-1990"]:visible']],
  '在站內打開捐款表單': [['a[href$="/donate/"]:visible', '[data-donate-inline] summary'], [menu, '#site-nav a[href$="/donate/"]:visible', '[data-donate-inline] summary'], ['a[href$="/donate/"]:visible', 'see:iframe.donate-frame']],
};

const browser = await chromium.launch();
const sizes = [['390', { width: 390, height: 844 }], ['1440', { width: 1440, height: 900 }]];
const lines = await Promise.all(sizes.map(async ([size, viewport]) => {
  const rows = [];
  for (const [task, routes] of Object.entries(TASKS)) {
    const cells = [];
    for (const [name, base] of sites) {
      let best = null;
      for (const route of routes) {
        const context = await browser.newContext({ viewport, locale: 'zh-TW', timezoneId: 'Asia/Taipei', reducedMotion: 'reduce' });
        await installRoutes(context, base, { data: 'normal', agent: 'ok', submit: 'ok' });
        const page = await context.newPage();
        await page.clock.setFixedTime(new Date(NOW));
        await page.goto(`${base}/`);
        await page.waitForTimeout(400);
        let taps = 0, screens = 0, done = true;
        for (const step of route) {
          const see = step.startsWith('see:');
          const target = page.locator(see ? step.slice(4) : step).first();
          if (!await target.count()) { done = false; break; }
          const from = await page.evaluate(() => scrollY);
          await target.scrollIntoViewIfNeeded({ timeout: 3000 }).catch(() => { done = false; });
          if (!done) break;
          screens += Math.abs(await page.evaluate(() => scrollY) - from) / viewport.height;
          if (!see) {
            await target.click({ timeout: 3000 }).catch(() => { done = false; });
            if (!done) break;
            taps += 1;
            await page.waitForTimeout(500);
          }
        }
        await context.close();
        if (done && (!best || taps + screens < best.taps + best.screens)) best = { taps, screens };
      }
      cells.push(`${name}: ${best ? `${best.taps} taps, ${best.screens.toFixed(1)} screens` : 'no such route'}`);
    }
    rows.push(`${size} | ${task} | ${cells.join(' | ')}`);
  }
  return rows;
}));
await browser.close();
console.log(lines.flat().join('\n'));
