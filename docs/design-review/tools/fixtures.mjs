// Freeze every external data source once per hill climb, so the baseline and
// each candidate are photographed against identical data.
//   node fixtures.mjs REPO_DIR DATA_DIR
//
// Writes into DATA_DIR:
//   gviz/<tab>.json        Google Visualization tables built from the repo's
//                          committed last-good CSVs (static/data/*.csv)
//   observe.json           Chumei /api/org/465.json shape, built from
//                          data/generated/observe_updates.json
//   assets/, remote/       cached post images, video thumbnails, album covers
//   guestbook.json         fictional guestbook messages
//   discord.json           one real public Discord invite response (counts only)
//   calendar.har           one recording of the public Google Calendar embed
//   host-404.html          the hosting provider's own 404 page
// Run deidentify.py data DATA_DIR afterwards.
// Nothing is written to any production source; every request here is a GET.
import { chromium } from 'playwright';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const [repo, out] = process.argv.slice(2);
mkdirSync(join(out, 'gviz'), { recursive: true });

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      row.push(field); field = '';
      if (row.some((cell) => cell !== '')) rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows;
}

for (const tab of ['chronology_events', 'gallery_albums', 'links']) {
  copyFileSync(join(repo, 'static/data', `${tab}.csv`), join(out, 'gviz', `${tab}.csv`));
  const [header, ...rows] = parseCsv(readFileSync(join(repo, 'static/data', `${tab}.csv`), 'utf8').replace(/^﻿/, ''));
  const table = {
    cols: header.map((label, index) => ({ id: String.fromCharCode(65 + index), label, type: 'string' })),
    rows: rows.map((cells) => ({ c: header.map((_, index) => (cells[index] ? { v: cells[index] } : null)) })),
  };
  writeFileSync(join(out, 'gviz', `${tab}.json`), JSON.stringify(table));
}

const observe = JSON.parse(readFileSync(join(repo, 'data/generated/observe_updates.json'), 'utf8'));
const api = {
  schemaVersion: 1,
  generatedAt: observe.source_generated_at,
  org: { id: 465, name: '陽明交大竹韻口琴社', pageUrl: 'https://chumei.observe.tw/org/465/' },
  items: observe.items.map((item) => ({
    id: item.id, title: item.title, url: item.link, platform: item.platform,
    image: item.image, publishedAt: item.posted_at_local.replace(/\//g, '-').replace(' ', 'T') + ':00+08:00',
  })),
};
writeFileSync(join(out, 'observe.json'), JSON.stringify(api, null, 2));

// Remote images the pages show, cached once. deidentify.py then blurs faces.
async function cache(url, path) {
  if (existsSync(path)) return;
  mkdirSync(dirname(path), { recursive: true });
  const response = await fetch(url);
  if (!response.ok) { console.warn(response.status, url); return; }
  writeFileSync(path, Buffer.from(await response.arrayBuffer()));
}
const remote = {};
const addRemote = (url) => { remote[url] ||= `remote/${Object.keys(remote).length}.jpg`; };
for (const { youtube } of JSON.parse(readFileSync(join(repo, 'data/donate_videos.json'), 'utf8'))) addRemote(`https://i.ytimg.com/vi/${youtube}/mqdefault.jpg`);
for (const [, url] of readFileSync(join(repo, 'data/concert1151.yaml'), 'utf8').matchAll(/(?:thumbnail|cover): (https:\S+)/g)) addRemote(url);
writeFileSync(join(out, 'remote.json'), JSON.stringify(remote, null, 2));
await Promise.all([
  ...observe.items.filter((item) => item.image).map((item) => cache(item.image.url, join(out, 'assets', new URL(item.image.url).pathname.replace(/^\/assets\//, '')))),
  ...Object.entries(remote).map(([url, path]) => cache(url, join(out, path))),
]);

// Guestbook: fictional visitors only, never the real messages.
const say = (ID, Name, Text, CreatedAt, Replies = []) => ({ ID, Name, Text, CreatedAt, ParentMessageID: null, Replies });
writeFileSync(join(out, 'guestbook.json'), JSON.stringify({
  messages: [
    say(3, '路過的琴友', '第一次聽到低音口琴現場，原來整首歌的節拍都是它撐起來的。謝謝兩社的同學！', '2026-12-08T21:12:00+08:00', [
      { ID: 4, Name: '竹韻小編', Text: '謝謝你來！每週二晚上社課都可以來旁聽。', CreatedAt: '2026-12-09T10:05:00+08:00', ParentMessageID: 3 }]),
    say(2, 'Listener A', 'The Piazzolla piece was beautiful. Thank you for sharing the recording!', '2026-12-06T09:30:00+08:00'),
    say(1, '畢業很久的社員', '看到社團復社真的很感動，壓軸大家一起吹的時候眼眶都濕了。', '2026-12-04T22:41:00+08:00'),
  ],
  pagination: { page: 1, limit: 20, total: 4, totalPages: 1, hasNext: false, hasPrevious: false },
}, null, 2));

const notFound = await fetch('https://harmonica.nycu.club/no-such-page/');
writeFileSync(join(out, 'host-404.html'), await notFound.text());

if (!existsSync(join(out, 'discord.json'))) {
  const response = await fetch('https://discord.com/api/v10/invites/uEQDCbnY8P?with_counts=true&with_expiration=true', { headers: { Accept: 'application/json' } });
  const invite = await response.json();
  // Keep only what the landing page reads.
  writeFileSync(join(out, 'discord.json'), JSON.stringify({
    guild: { name: invite.guild?.name, description: invite.guild?.description },
    approximate_presence_count: invite.approximate_presence_count,
    approximate_member_count: invite.approximate_member_count,
  }, null, 2));
}

const CAL = 'https://calendar.google.com/calendar/embed?src=bmhc1968%40gmail.com&ctz=Asia%2FTaipei&hl=zh_TW&mode=AGENDA&showTitle=0&showPrint=0&showCalendars=0&showTz=0&showTab=1&wkst=1';
if (!existsSync(join(out, 'calendar.har'))) {
  const browser = await chromium.launch();
  const context = await browser.newContext({ recordHar: { path: join(out, 'calendar.har'), urlFilter: /google|gstatic/, content: 'embed' }, locale: 'zh-TW', timezoneId: 'Asia/Taipei' });
  const page = await context.newPage();
  await page.goto(CAL, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
  await page.waitForTimeout(3000);
  await page.screenshot({ path: join(out, 'calendar-recorded.png') });
  await context.close();
  await browser.close();
}
console.log('fixtures ready in', out);
