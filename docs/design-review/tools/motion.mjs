// Record the same interactions twice, with normal and with reduced motion.
//   node motion.mjs BASE_URL OUT_DIR [flow-filter]
// Per flow and mode: screencast frames with timestamps (frames.json), which
// motion.py lays out as a filmstrip. Time zero is the moment the page receives
// the click or key, not when the tool asked for it. External requests go to mocks.mjs.
import { chromium } from 'playwright';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { installRoutes } from './mocks.mjs';
import { NOW } from './states.mjs';

const [base, out, filter = ''] = process.argv.slice(2);
const PHONE = { width: 390, height: 844 }, DESK = { width: 1280, height: 800 };
const at = (page, selector) => page.locator(selector).first();

// mark(label) names the moment an action starts; the strip samples after it.
const FLOWS = {
  'phone-menu': { path: '/', view: PHONE, run: async (page, mark) => { await mark('點開選單'); await page.click('#nav-toggle'); await page.waitForTimeout(700); await mark('點 × 收起'); await page.click('#nav-toggle'); await page.waitForTimeout(500); } },
  'video-strip': { path: '/about/', view: DESK, prepare: (page) => at(page, '#donate-video-track').scrollIntoViewIfNeeded(), run: async (page, mark) => {
    await mark('放著不動'); await page.waitForTimeout(1200);
    const controls = at(page, '[data-strip-controls="donate-video-track"], .recent-videos');
    if (await controls.locator('[data-strip-step="1"]').count()) { await mark('按「往後」'); await controls.locator('[data-strip-step="1"]').click(); await page.waitForTimeout(1000); }
    await mark('點影片開播放視窗'); await page.locator('[data-video-id]:visible').nth(3).click(); await page.waitForTimeout(700); } },
  'chat': { path: '/', view: PHONE, delay: 1200, run: async (page, mark) => { await page.click('#nav-toggle'); await page.waitForTimeout(400); await mark('從選單點「詢問竹韻」'); await at(page, '#site-nav [data-agent-open]').click(); await page.waitForTimeout(1300); await mark('點「如何加入？」（回應延遲 1.2 秒）'); await at(page, '[data-agent-question]').click(); await page.waitForTimeout(2200); } },
  'calendar-loading': { path: '/#calendar', view: PHONE, delay: 1500, run: async (page, mark) => { const fold = page.locator('[data-agenda-full] summary'); if (await fold.count()) { await mark('展開完整行事曆（回應延遲 1.5 秒）'); await fold.click(); } else await mark('開頁（回應延遲 1.5 秒）'); await page.waitForTimeout(5400); } },
  'chronology-jump': { path: '/chronology/', view: PHONE, run: async (page, mark) => {
    const select = page.locator('[data-chronology-jump] select');
    if (await select.isVisible().catch(() => false)) { await mark('在年代選單選「1990 年代」'); await select.selectOption('decade-1990'); await page.waitForTimeout(1500); return; }
    const link = page.locator('[data-chronology-decades] a', { hasText: '1990' }); if (!await link.count()) return; await mark('點「1990」'); await link.click(); await page.waitForTimeout(1500); } },
  'chronology-filter': { path: '/chronology/', view: PHONE, run: async (page, mark) => {
    if (!await page.locator('[data-chronology-tools]').count()) return;
    await mark('點「比賽」'); await page.click('[data-chronology-tools] [data-kind="contest"]'); await page.waitForTimeout(700);
    await mark('在搜尋欄輸入「四重奏」'); await page.fill('[data-chronology-search]', '四重奏'); await page.waitForTimeout(700); } },
  'concert-cast': { path: '/1151/#show-nycu', view: PHONE, prepare: (page) => at(page, '.concert-program__listen').scrollIntoViewIfNeeded(), run: async (page, mark) => {
    if (!await page.locator('.concert-cast summary').count()) return;
    await mark('展開第 1 首的名單'); await at(page, '.concert-cast summary').click(); await page.waitForTimeout(700);
    await mark('點「看全部演出者」'); await at(page, '.concert-program__toggle:visible').click(); await page.waitForTimeout(700); } },
  'discord-loading': { path: '/discord/', view: PHONE, delay: 1200, early: true, run: async (page, mark) => { await mark('開頁（回應延遲 1.2 秒）'); await page.waitForTimeout(2200); } },
  'concert-tabs': { path: '/1151/', view: PHONE, run: async (page, mark) => { await mark('從主視覺前往場次'); await at(page, '.concert-hero a[href="#show-nycu"], .concert-hero a[href="#shows"]').click(); await page.waitForTimeout(1300); await mark('切換到 12.08'); await page.click('#tab-nthu'); await page.waitForTimeout(700); } },
  'concert-player': { path: '/1151/', view: PHONE, prepare: (page) => at(page, '.concert-program__listen').scrollIntoViewIfNeeded(), run: async (page, mark) => { await mark('點曲名播放'); await at(page, '.concert-program__listen').click(); await page.waitForTimeout(700); await mark('按「下一首」'); await page.click('.concert-video-dialog__step[data-step="1"]'); await page.waitForTimeout(600); } },
  'guestbook-send': { path: '/1151/#guestbook', view: PHONE, delay: 1000, prepare: async (page) => { await page.waitForTimeout(1200); await page.fill('[name=name]', '測試訪客'); await page.fill('[name=text]', '謝謝大家的演出！'); }, run: async (page, mark) => { await mark('送出留言（回應延遲 1 秒）'); await page.click('.concert-guestbook__form button[type=submit]'); await page.waitForTimeout(2600); } },
  'screen-fullscreen': { path: '/p/screen/', view: { width: 1280, height: 720 }, run: async (page, mark) => {
    await mark('移動滑鼠，操作提示出現'); await page.mouse.move(400, 300); await page.waitForTimeout(700);
    await mark('用滑鼠點「進入全螢幕」，之後停手'); await page.click('[data-fullscreen-button]'); await page.waitForTimeout(3900);
    await mark('提示淡出後按 2 換曲'); await page.keyboard.press('2'); await page.waitForTimeout(1000);
    await mark('再移動滑鼠'); await page.mouse.move(700, 420); await page.waitForTimeout(700); } },
  'chat-large-text': { path: '/', view: { width: 320, height: 700 }, delay: 1500, prepare: async (page) => { await page.addStyleTag({ content: 'html { font-size: 200% !important; }' }); await page.evaluate(() => window.dispatchEvent(new Event('resize'))); await page.click('#nav-toggle'); await page.click('#site-nav [data-agent-open]'); await page.locator('deep-chat:not([hidden])').waitFor(); await page.waitForTimeout(500); }, run: async (page, mark) => { await mark('320 px 寬、文字放大 200%：點「如何加入？」'); await at(page, '[data-agent-question]').click(); await page.waitForTimeout(2700); } },
  'screen-songs': { path: '/p/screen/', view: { width: 1280, height: 720 }, run: async (page, mark) => { await mark('按 1'); await page.keyboard.press('1'); await page.waitForTimeout(600); await mark('按 2'); await page.keyboard.press('2'); await page.waitForTimeout(600); await mark('放著不動（操作提示淡出）'); await page.waitForTimeout(3600); } },
};

// Headless fullscreen takes the size of the virtual screen, so give it the flow's own.
const browser = await chromium.launch({ args: ['--screen-info={1280x720}'] });
async function record(name, flow, mode) {
  const dir = join(out, `${name}--${mode}`);
  rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: flow.view, screen: flow.view, locale: 'zh-TW', timezoneId: 'Asia/Taipei', colorScheme: 'light', reducedMotion: mode === 'reduced' ? 'reduce' : 'no-preference', hasTouch: flow.view.width < 500 });
  await installRoutes(context, base, { data: 'normal', agent: 'ok', submit: 'ok', delay: flow.delay });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  await page.clock.setFixedTime(new Date(NOW));
  const cdp = await context.newCDPSession(page);
  const frames = [], marks = [];
  cdp.on('Page.screencastFrame', ({ data, metadata, sessionId }) => { frames.push({ t: metadata.timestamp * 1000, data }); cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });
  const start = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 80, everyNthFrame: 1 });
  let pending = null;
  const mark = async (label) => { marks.push(pending = { t: Date.now(), label }); };
  // The first input after a mark (or the first paintable document) sets its time.
  page.on('console', (message) => { if (message.text() === 'review-input' && pending) { pending.t = Date.now(); pending = null; } });
  page.on('domcontentloaded', () => { if (flow.early && marks[0]) marks[0].t = Date.now(); });
  await page.addInitScript(() => ['pointerdown', 'pointermove', 'keydown'].forEach((type) => addEventListener(type, () => console.debug('review-input'), true)));
  if (flow.early) { await start(); await Promise.all([page.goto(base + flow.path, { waitUntil: 'commit' }), flow.run(page, mark)]); }
  else { await page.goto(base + flow.path, { waitUntil: 'load' }); await page.waitForTimeout(700); if (flow.prepare) { await flow.prepare(page); await page.waitForTimeout(500); } await start(); await page.waitForTimeout(150); await flow.run(page, mark); }
  const end = Date.now();
  await cdp.send('Page.stopScreencast').catch(() => {});
  frames.forEach((frame, index) => writeFileSync(join(dir, `${String(index).padStart(4, '0')}.jpg`), Buffer.from(frame.data, 'base64')));
  writeFileSync(join(dir, 'frames.json'), JSON.stringify({ name, mode, end, marks, frames: frames.map((frame) => frame.t) }));
  await context.close();
  return `${name}--${mode}: ${frames.length} frames`;
}
const jobs = Object.entries(FLOWS).filter(([name]) => new RegExp(filter).test(name)).flatMap(([name, flow]) => ['normal', 'reduced'].map((mode) => [name, flow, mode]));
await Promise.all(Array.from({ length: 2 }, async () => { for (let job = jobs.shift(); job; job = jobs.shift()) console.log(await record(...job).catch((error) => `FAILED ${job[0]} ${job[2]} ${error.message.split('\n')[0]}`)); }));
await browser.close();
