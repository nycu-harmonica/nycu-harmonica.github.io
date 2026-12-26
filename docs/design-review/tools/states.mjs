// Screenshot inventory for the design review (documented in ../2026-12/states.md).
//
// data:    normal | loading | error | empty   (every external source at once)
// theme:   light (default) | dark
// sizes:   subset of SIZES (default: desktop + mobile)
// steps:   [action, selector, value?] run in order after load
// anchor:  start the shot at this element        viewportOnly: one screen only
// agent:   ok | error | blocked                  how the Q&A service answers
// submit:  ok | error                            how the guestbook answers a post
export const SIZES = {
  desktop: { width: 1440, height: 900, deviceScaleFactor: 1, maxHeight: 2400 },
  mobile: { width: 390, height: 844, deviceScaleFactor: 2, maxHeight: 1688, isMobile: true, hasTouch: true },
  tablet: { width: 820, height: 1180, deviceScaleFactor: 1, maxHeight: 1640, isMobile: true, hasTouch: true },
  // Text enlarged to 200 % in the browser on the narrowest phone.
  large: { width: 320, height: 700, deviceScaleFactor: 2, maxHeight: 1500, isMobile: true, hasTouch: true, textScale: 200 },
  screen: { width: 1920, height: 1080, deviceScaleFactor: 1, maxHeight: 1080 },
};

const D = ['desktop'], M = ['mobile'], ALL = ['desktop', 'mobile', 'tablet'];
// Wide screens have a floating button, narrow ones a menu entry; use whichever shows.
const openAgent = [['clickIfVisible', 'body:has([data-agent-open]) #nav-toggle:visible'], ['clickIfVisible', '#site-nav [data-agent-open]:visible'], ['clickIfVisible', '#website-agent-launch:visible'], ['wait', 'deep-chat:not([hidden]):visible, #website-agent-loading:visible'], ['pause', '', 700]];
const askAgent = [...openAgent, ['click', '[data-agent-question]'], ['pause', '', 900]];
const leaveMessage = [['fill', '[name=name]', '測試訪客'], ['fill', '[name=text]', '謝謝大家的演出！'], ['click', '.concert-guestbook__form button[type=submit]'], ['pause', '', 500]];

// Versions with a built-in agenda keep the Google calendar and the form folded; open them first.
// home-calendar shows the site's own list of past events where there is one; the dark,
// loading and error states open the Google view.
const OPEN_LIST = [['clickIfVisible', 'body:has([data-agenda-past]) [data-agenda-past] summary'], ['clickIfVisible', 'body:not(:has([data-agenda-past])) [data-agenda-full] summary'], ['tour', '', 0]];
const OPEN_CALENDAR = [['clickIfVisible', '[data-agenda-full] summary'], ['tour', '', 0]];
const OPEN_FORM = [['clickIfVisible', '[data-donate-inline] summary'], ['tour', '', 0]];

export const STATES = [
  // Home
  { id: 'home', path: '/', sizes: ALL },
  { id: 'home-dark', path: '/', theme: 'dark' },
  { id: 'home-calendar', path: '/', anchor: '#calendar', steps: OPEN_LIST },
  { id: 'home-calendar-dark', path: '/', anchor: '#calendar', theme: 'dark', steps: OPEN_CALENDAR },
  { id: 'home-loading', path: '/', anchor: '#calendar', data: 'loading', steps: OPEN_CALENDAR },
  { id: 'home-error', path: '/', anchor: '#calendar', data: 'error', steps: OPEN_CALENDAR },
  { id: 'home-empty', path: '/', anchor: '#calendar', data: 'empty' },
  { id: 'home-menu-open', path: '/', sizes: M, steps: [['click', '#nav-toggle']], viewportOnly: true },
  { id: 'home-video', path: '/', steps: [['clickIfVisible', 'a#recent-videos'], ['click', '[data-video-id]']], viewportOnly: true },
  // The narrowest phone with text at 200 %
  { id: 'large-home', path: '/', sizes: ['large'] },
  { id: 'large-participate', path: '/participate/', sizes: ['large'] },
  { id: 'large-donate', path: '/donate/', anchor: '#donate-ways-title', sizes: ['large'] },
  { id: 'large-chronology', path: '/chronology/', sizes: ['large'] },
  { id: 'large-concert', path: '/1151/', anchor: '#shows', sizes: ['large'] },
  { id: 'large-agent', path: '/', steps: askAgent, viewportOnly: true, sizes: ['large'] },
  // Q&A dialog (shared by every standard page)
  { id: 'agent-open', path: '/', steps: openAgent, viewportOnly: true },
  { id: 'agent-answer', path: '/', steps: askAgent, viewportOnly: true },
  { id: 'agent-answer-dark', path: '/', theme: 'dark', steps: askAgent, viewportOnly: true },
  { id: 'agent-error', path: '/', agent: 'error', steps: askAgent, viewportOnly: true, sizes: M },
  { id: 'agent-blocked', path: '/', agent: 'blocked', steps: openAgent, viewportOnly: true, sizes: M },
  // About
  { id: 'about', path: '/about/' },
  { id: 'about-dark', path: '/about/', theme: 'dark' },
  { id: 'about-contact', path: '/about/', anchor: '#join' },
  // Chronology
  { id: 'chronology', path: '/chronology/', sizes: ALL },
  { id: 'chronology-dark', path: '/chronology/', theme: 'dark' },
  { id: 'chronology-loading', path: '/chronology/', data: 'loading', sizes: M },
  { id: 'chronology-error', path: '/chronology/', data: 'error' },
  { id: 'chronology-empty', path: '/chronology/', data: 'empty', sizes: M },
  // Participate, donate, finance, site guide
  { id: 'participate', path: '/participate/' },
  { id: 'participate-dark', path: '/participate/', theme: 'dark', sizes: M },
  { id: 'donate', path: '/donate/', sizes: ALL },
  { id: 'donate-dark', path: '/donate/', theme: 'dark' },
  { id: 'donate-form', path: '/donate/', anchor: '#donate-ways-title', steps: OPEN_FORM },
  { id: 'donate-form-dark', path: '/donate/', anchor: '#donate-ways-title', theme: 'dark', sizes: D, steps: OPEN_FORM },
  { id: 'donate-form-error', path: '/donate/', anchor: '#donate-ways-title', data: 'error', steps: OPEN_FORM },
  { id: 'donate-copied', path: '/donate/', anchor: '#donate-instruments', sizes: M, steps: [['click', '#donate-instruments [data-copy-email]']], viewportOnly: true },
  { id: 'finance', path: '/finance/' },
  { id: 'finance-dark', path: '/finance/', theme: 'dark', sizes: M },
  { id: 'site-guide', path: '/site-guide/' },
  { id: 'site-guide-dark', path: '/site-guide/', theme: 'dark', sizes: D },
  // Discord invitation
  { id: 'discord', path: '/discord/', viewportOnly: true },
  { id: 'discord-dark', path: '/discord/', viewportOnly: true, theme: 'dark' },
  { id: 'discord-loading', path: '/discord/', viewportOnly: true, data: 'loading', sizes: M },
  { id: 'discord-error', path: '/discord/', viewportOnly: true, data: 'error' },
  { id: 'discord-empty', path: '/discord/', viewportOnly: true, data: 'empty', sizes: M },
  { id: 'discord-copied', path: '/discord/', viewportOnly: true, sizes: D, steps: [['click', '[data-copy-invite]']] },
  // Join redirect (held so the interstitial stays visible) and not-found
  { id: 'join', path: '/join/', viewportOnly: true },
  { id: 'join-dark', path: '/join/', theme: 'dark', viewportOnly: true, sizes: M },
  { id: 'not-found', path: '/no-such-page/', viewportOnly: true },
  { id: 'not-found-dark', path: '/no-such-page/', viewportOnly: true, theme: 'dark', sizes: M },
  // Concert (its own single dusk theme, light and dark alike)
  { id: 'concert', path: '/1151/', sizes: ALL, viewportOnly: true },
  { id: 'concert-shows', path: '/1151/', anchor: '#shows' },
  { id: 'concert-shows-nthu', path: '/1151/#show-nthu', anchor: '#shows' },
  { id: 'concert-video', path: '/1151/', steps: [['click', '.concert-program__listen']], viewportOnly: true },
  { id: 'concert-album', path: '/1151/', anchor: '#album' , viewportOnly: true },
  { id: 'concert-credits', path: '/1151/', anchor: '#credits' },
  { id: 'concert-guestbook', path: '/1151/', anchor: '#support' },
  { id: 'concert-guestbook-loading', path: '/1151/', anchor: '#guestbook', data: 'loading', sizes: M, viewportOnly: true },
  { id: 'concert-guestbook-error', path: '/1151/', anchor: '#guestbook', data: 'error', viewportOnly: true, sizes: M },
  { id: 'concert-guestbook-empty', path: '/1151/', anchor: '#guestbook', data: 'empty', viewportOnly: true, sizes: M },
  { id: 'concert-guestbook-sent', path: '/1151/', anchor: '#guestbook', submit: 'ok', steps: leaveMessage, viewportOnly: true, sizes: D },
  { id: 'concert-guestbook-failed', path: '/1151/', anchor: '#guestbook', submit: 'error', steps: leaveMessage, viewportOnly: true, sizes: M },
  // Projection screen: 16:9 only
  { id: 'screen', path: '/p/screen/', sizes: ['screen'], viewportOnly: true },
  // Operator hints fade after 3 s without input; this one shows what the hall sees.
  { id: 'screen-song', path: '/p/screen/?song=2', sizes: ['screen'], viewportOnly: true, steps: [['pause', '', 3600]] },
].map((state) => ({ sizes: ['desktop', 'mobile'], data: 'normal', theme: 'light', agent: 'ok', submit: 'ok', ...state }));

// Boards group related shots so a reviewer sees one interface at a time.
export const BOARDS = {
  '01-home': ['home', 'home-dark'],
  '02-home-calendar': ['home-calendar', 'home-calendar-dark'],
  '03-home-states': ['home-loading', 'home-error', 'home-empty'],
  '04-home-dialogs': ['home-menu-open', 'home-video'],
  '05-agent': ['agent-open', 'agent-answer', 'agent-answer-dark', 'agent-error', 'agent-blocked'],
  '06-about': ['about', 'about-dark', 'about-contact'],
  '07-chronology': ['chronology', 'chronology-dark'],
  '08-chronology-states': ['chronology-loading', 'chronology-error', 'chronology-empty'],
  '09-participate': ['participate', 'participate-dark'],
  '10-donate': ['donate', 'donate-dark'],
  '11-donate-form': ['donate-form', 'donate-form-dark', 'donate-form-error', 'donate-copied'],
  '12-finance': ['finance', 'finance-dark'],
  '13-site-guide': ['site-guide', 'site-guide-dark'],
  '14-discord': ['discord', 'discord-dark'],
  '15-discord-states': ['discord-loading', 'discord-error', 'discord-empty', 'discord-copied'],
  '16-join': ['join', 'join-dark'],
  '17-not-found': ['not-found', 'not-found-dark'],
  '18-concert': ['concert', 'concert-video', 'concert-album'],
  '19-concert-shows': ['concert-shows', 'concert-shows-nthu'],
  '20-concert-credits': ['concert-credits', 'concert-guestbook'],
  '21-concert-guestbook': ['concert-guestbook-loading', 'concert-guestbook-error', 'concert-guestbook-empty', 'concert-guestbook-sent', 'concert-guestbook-failed'],
  '22-screen': ['screen', 'screen-song'],
  '23-large-text': ['large-home', 'large-participate', 'large-donate', 'large-chronology', 'large-concert', 'large-agent'],
};

// Fixed clock so "now", relative dates and the calendar agenda never drift.
export const NOW = '2026-12-23T12:00:00+08:00';
