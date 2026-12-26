// Answers every external request from the frozen fixtures, or aborts it, so
// neither the screenshots nor the checks touch a production data source.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const dir = process.env.REVIEW_DATA || '/tmp/bmhc-review/data';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'cache-control': 'no-store' };
const hang = () => new Promise(() => {});
const json = (body, status = 200) => ({ status, headers: CORS, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });
const read = (name) => JSON.parse(readFileSync(join(dir, name), 'utf8'));
const decode = (content) => Buffer.from(content.text, content.encoding === 'base64' ? 'base64' : 'utf8');

const sources = JSON.parse(readFileSync(join(HERE, '../../../scripts/sources.json'), 'utf8'));
const tabByGid = Object.fromEntries(Object.entries(sources.tabs).map(([tab, { gid }]) => [String(gid), tab]));
const gviz = Object.fromEntries(Object.values(tabByGid).map((tab) => [tab, read(`gviz/${tab}.json`)]));
const harPath = join(dir, 'calendar.har');
const har = read('calendar.har').log.entries;
const calendarHtml = decode(har.find((e) => e.request.url.includes('/calendar/embed?') && e.response.status === 200).response.content);
const eventEntries = har.filter((e) => /calendar\/v3\/calendars\/[^/]+\/events/.test(e.request.url));
const [observe, discord, guestbook, remote] = ['observe.json', 'discord.json', 'guestbook.json', 'remote.json'].map(read);
const host404 = readFileSync(join(dir, 'host-404.html'), 'utf8');

// Third-party frames we do not control are drawn as labelled stand-ins.
const FORM = `<!doctype html><meta charset="utf-8"><style>body{margin:0;padding:12px 5%;font:15px/1.6 "Noto Sans CJK TC",sans-serif;color:#202124}div{margin:0 auto 12px;padding:22px 24px;max-width:640px;min-height:196px;box-sizing:border-box;border:1px solid #dadce0;border-radius:8px;background:#fff}h1{margin:0 0 8px;font-size:28px;font-weight:400}p{margin:4px 0}i{display:block;width:55%;margin-top:26px;border-bottom:1px solid #bdc1c6}.top{border-top:10px solid #176b84}</style><div class="top"><h1>捐款確認表單</h1><p>（Google 表單示意，第三方內容）</p></div>${['電子郵件', '姓名', '聯絡電話', '匯款帳號末五碼', '匯款金額', '匯款日期', '有其他想對竹韻口琴社說的話嗎？'].map((q) => `<div>${q}<i></i></div>`).join('')}`;
const PLAYER = '<!doctype html><meta charset="utf-8"><style>body{margin:0;height:100vh;display:grid;place-items:center;background:#0f0f0f;color:#fff;font:15px "Noto Sans CJK TC",sans-serif}b{display:block;width:68px;height:48px;margin:0 auto 12px;border-radius:12px;background:#f03}</style><p><b></b>YouTube 播放器（第三方內容）</p>';
const ANSWER = { answer: '零基礎也歡迎。可以先來旁聽一堂社課，決定加入後填寫入社表單；社費一學期 NT$500、一年 NT$1,000。', sources: [{ label: '加入社團', url: 'https://harmonica.nycu.club/participate/' }, { label: 'Discord', url: 'https://harmonica.nycu.club/discord/' }] };

export async function installRoutes(context, base, state) {
  const mode = state.data;
  // state.delay slows every answer down so recordings show the waiting state.
  const wait = () => new Promise((done) => setTimeout(done, state.delay || 0));
  const live = (respond, failure = (route) => route.abort('connectionrefused')) => async (route) => {
    await wait();
    if (mode === 'loading') return hang();
    if (mode === 'error') return failure(route);
    return respond(route);
  };
  const failJson = (route) => route.fulfill(json({ error: 'Server error.' }, 500));
  // Lowest precedence: nothing else may leave the machine.
  await context.route((url) => !['127.0.0.1', 'localhost'].includes(url.hostname), (route) => route.abort('blockedbyclient'));
  if (mode === 'normal' || mode === 'empty') {
    await context.routeFromHAR(harPath, { url: /google\.com|gstatic\.com/, notFound: 'abort' });
  }
  if (mode === 'empty') {
    // Same recording, same months on screen, but the calendar has no events.
    await context.route(/clients6\.google\.com\/calendar\/v3\/calendars\/[^/]+\/events/, (route) => {
      const entry = eventEntries.find((e) => e.request.url === route.request().url()) || eventEntries[0];
      return route.fulfill(json({ ...JSON.parse(decode(entry.response.content).toString('utf8')), items: [] }));
    });
  }
  await context.route(/calendar\.google\.com\/calendar\/embed\?/, live((route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: calendarHtml })));
  await context.route(/^https:\/\/www\.(google|gstatic)\.com\/generate_204$/, live((route) => route.fulfill({ status: 204 })));
  await context.route(/docs\.google\.com\/forms\//, live((route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: FORM })));
  await context.route(/www\.youtube(-nocookie)?\.com\/embed\//, (route) => route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: PLAYER }));
  await context.route(/docs\.google\.com\/spreadsheets\/d\/[^/]+\/gviz\/tq/, live((route) => {
    const url = new URL(route.request().url());
    const callback = (url.searchParams.get('tqx') || '').match(/responseHandler:([A-Za-z0-9_$]+)/)?.[1];
    const tab = tabByGid[url.searchParams.get('gid')];
    if (!callback || !tab) return route.fulfill({ status: 404, body: '' });
    const table = mode === 'empty' ? { cols: gviz[tab].cols, rows: [] } : gviz[tab];
    return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: `/*O_o*/\n${callback}(${JSON.stringify({ version: '0.6', reqId: '0', status: 'ok', sig: '0', table })});` });
  }));
  // The chronology tab is read through the CSV export instead of gviz.
  await context.route(/docs\.google\.com\/spreadsheets\/d\/[^/]+\/export\?/, live((route) => {
    const tab = tabByGid[new URL(route.request().url()).searchParams.get('gid')];
    const csv = readFileSync(join(dir, `gviz/${tab}.csv`), 'utf8');
    return route.fulfill({ status: 200, headers: CORS, contentType: 'text/csv; charset=utf-8', body: mode === 'empty' ? csv.split(/\r?\n/)[0] : csv });
  }));
  await context.route('https://chumei.observe.tw/api/org/465.json', live((route) => route.fulfill(json(mode === 'empty' ? { ...observe, items: [] } : observe)), failJson));
  await context.route('https://chumei.observe.tw/assets/**', (route) => {
    const path = join(dir, 'assets', new URL(route.request().url()).pathname.replace(/^\/assets\//, ''));
    return existsSync(path) ? route.fulfill({ status: 200, headers: CORS, path }) : route.abort();
  });
  await context.route((url) => url.href in remote, (route) => route.fulfill({ status: 200, headers: CORS, path: join(dir, remote[route.request().url()]) }));
  await context.route('https://discord.com/api/**', live((route) => route.fulfill(json(mode === 'empty'
    ? { guild: { name: discord.guild.name, description: null }, approximate_presence_count: 0, approximate_member_count: 0 } : discord)), failJson));
  await context.route('https://guestbooks.meadow.cafe/**', async (route) => {
    if (route.request().method() === 'POST') await wait();
    if (route.request().method() === 'POST') return route.fulfill(state.submit === 'ok' ? json({ success: true }) : json({ success: false }, 500));
    return live((r) => r.fulfill(json(mode === 'empty' ? { messages: [], pagination: { hasNext: false } } : guestbook)), failJson)(route);
  });
  await context.route(/\.ts\.net:8443\//, async (route) => {
    if (route.request().url().endsWith('/ask')) await wait();
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    if (route.request().url().endsWith('/challenge')) return route.fulfill(json({}, 503));
    return route.fulfill(state.agent === 'error' ? json({}, 503) : json(ANSWER));
  });
  if (state.agent === 'blocked') await context.route(/deepChat\.bundle/, (route) => route.abort());
  // The agenda is built into the page; an empty calendar means no items there.
  if (mode === 'empty') await context.route((url) => url.origin === new URL(base).origin && url.pathname === '/', async (route) => {
    const response = await route.fetch();
    return route.fulfill({ response, body: (await response.text()).replace(/<li data-agenda-item[\s\S]*?<\/li>/g, '') });
  });
  // /join/ redirects to the Google Form at once. Serve the same HTML with only
  // the redirect removed so the interstitial stays on screen.
  await context.route(/\/join\/$/, async (route) => {
    const response = await route.fetch();
    const body = (await response.text())
      .replace(/<meta[^>]+http-equiv="?refresh"?[^>]*>/i, '')
      .replace(/<script>\s*window\.location\.replace\([^<]*<\/script>/i, '');
    return route.fulfill({ response, body });
  });
  // The static host serves /404.html for unknown paths, or its own page.
  await context.route(/\/no-such-page\/$/, async (route) => {
    const response = await route.fetch({ url: `${base}/404.html` });
    return route.fulfill({ status: 404, contentType: 'text/html; charset=utf-8', body: response.ok() ? await response.text() : host404 });
  });
}
