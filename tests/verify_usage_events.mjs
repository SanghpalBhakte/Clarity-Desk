import './_toast-dom-shim.mjs';
// ==================================================================
// Clarity Desk: ANONYMOUS USAGE COUNTS (GoatCounter)
// ==================================================================
// Locked down here:
//  - the shipped build counts to the Clarity Desk site (sanghpal), and
//    with no code it sends nothing and writes nothing to storage;
//  - only fixed event names and lowercase parts go out (no names, emails
//    or typed text can become an event);
//  - only on the live sites, never in automated browsers or locally;
//  - "off" in Settings stops it and drops anything waiting;
//  - offline events wait (latest 30 kept) and go out when back online;
//  - "came back on a later day" is sent once; a student who already had a
//    desk when counting began is not counted as new;
//  - cos_usage is the only key written, is left out of backups and sync,
//    and never stops the old-address redirect;
//  - a week of use (second day, with a timetable or own task) is counted once
//    per Monday-to-Sunday week, and a saved Timetable link once per device;
//  - those, "link opened" and every once-per-device step end in a random part,
//    so classmates on one phone model and Wi-Fi are not merged into one visit;
//  - the first steps (setup, first class, first mark, first task, reminders, a
//    week later, home screen) are sent once, only for students who are new since
//    they were added, and never change what is saved.
// ==================================================================
process.env.TZ = 'Asia/Kolkata';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

const RealDate = Date;
let NOW = new RealDate('2026-10-27T10:00:00+05:30').getTime();
class FakeDate extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(NOW); }
  static now() { return NOW; }
}
globalThis.Date = FakeDate;

const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { for (const k of Object.keys(store)) delete store[k]; }
};
// Counts leave one at a time, with a wait between. Here the wait is over at once, except in the
// spacing checks, which hold it (holdWaits) and end it by hand.
const waits = []; let holdWaits = false;
globalThis.setTimeout = (fn, ms) => {
  if (!String(fn).includes('flushUsageQueue')) return 0;
  if (holdWaits) return waits.push([fn, ms]);
  fn(); return 0;
};
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.window = globalThis;
const domStub = (id) => ({ id, style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, remove() {}, focus() {}, value: '', textContent: '', innerHTML: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null });
globalThis.document = {
  getElementById: domStub,
  querySelector: () => null,
  querySelectorAll: () => [],
  activeElement: null, hidden: false,
  addEventListener() {}, removeEventListener() {},
  createElement: (tag) => ({ tagName: tag, style: {}, classList: { add() {}, remove() {} }, appendChild() {}, remove() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }),
  body: { appendChild() {} }, documentElement: { setAttribute() {}, getAttribute: () => null, style: {} }
};

const sent = [];
const nav = { userAgent: 'Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile', platform: 'Linux armv8l', maxTouchPoints: 5, onLine: true, webdriver: false, sendBeacon: (url) => { sent.push(url); return true; } };
Object.defineProperty(globalThis, 'navigator', { value: nav, configurable: true, writable: true });
Object.defineProperty(globalThis, 'location', { value: { hostname: 'claritydesk.web.app', search: '', hash: '' }, configurable: true, writable: true });

const stubImports = (src) => src.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: '', batch: '', roll: '' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = []; const QUICK_LINKS = []; const DEV_UPDATES = []; const NOTICES = [];
`);
const EXPORTS = 'return { trackUsage, trackUsageOnce, trackAppOpen, trackWeekActive, trackFirstSteps, commitExtractedTimetable, setLink: (v) => { pendingTimetableLink = v; }, flushUsageQueue, releaseWait: () => { _usageTimer = 0; }, onUsageToggle, loadUsage, addressMoveAction, GOATCOUNTER_CODE };';
const CODE_RE = /const GOATCOUNTER_CODE = '[^']*';/;
if (!CODE_RE.test(appSrc)) throw new Error('GOATCOUNTER_CODE line not found in app.js');
const shipped = new Function(`${stubImports(appSrc)}\n${EXPORTS}`)();
const off = new Function(`${stubImports(appSrc.replace(CODE_RE, "const GOATCOUNTER_CODE = '';"))}\n${EXPORTS}`)();
const makeApp = new Function(`${stubImports(appSrc.replace(CODE_RE, "const GOATCOUNTER_CODE = 'testsite';"))}\n${EXPORTS}`);
const app = makeApp();

function seed(extra = {}) {
  for (const k of Object.keys(store)) delete store[k];
  Object.assign(store, extra);
  sent.length = 0; holdWaits = false; waits.splice(0).forEach(([fn]) => fn()); sent.length = 0;
  nav.onLine = true; nav.webdriver = false;
  location.hostname = 'claritydesk.web.app';
  NOW = new RealDate('2026-10-27T10:00:00+05:30').getTime();
}
const paths = () => sent.map(u => decodeURIComponent(new URL(u).searchParams.get('p')));
// The same paths without the random ending of the events that have one.
const shape = (p) => p.replace(/\/[a-z0-9]{4}$/, '');
const SPLIT = eval(appSrc.match(/const USAGE_SPLIT = (\[[^\]]*\])/)[1]);
const names = () => paths().map(p => SPLIT.includes(p.split('/')[0]) ? shape(p) : p);

let total = 0, passed = 0; const errors = [];
function check(name, fn) {
  total++;
  try {
    const res = fn();
    if (res === true) { passed++; console.log(`✓ [PASS] ${name}`); }
    else { errors.push({ name, error: res }); console.error(`✗ [FAIL] ${name}: ${res}`); }
  } catch (err) { errors.push({ name, error: err.message }); console.error(`✗ [ERROR] ${name}: ${err.stack}`); }
}

console.log('==================================================================');
console.log('📊 ANONYMOUS USAGE COUNTS');
console.log('==================================================================');

check('Shipped build counts to the Clarity Desk GoatCounter site (sanghpal)', () => {
  seed();
  shipped.trackUsage('welcome_shown');
  const u = sent[0] && new URL(sent[0]);
  return shipped.GOATCOUNTER_CODE === 'sanghpal' && u && u.origin === 'https://sanghpal.goatcounter.com' && u.pathname === '/count'
    ? true : `code="${shipped.GOATCOUNTER_CODE}" sent=${sent.join(', ')}`;
});

check('With no code: nothing sent, nothing stored', () => {
  seed();
  off.trackAppOpen(); off.trackUsage('welcome_choice', 'scan'); off.trackUsageOnce('firstClass', 'first_class_saved');
  return sent.length === 0 && Object.keys(store).length === 0 ? true : `sent=${sent.length} keys=${Object.keys(store)}`;
});

check('With a code, an event goes to that GoatCounter site as an event', () => {
  seed();
  app.trackUsage('welcome_choice', 'scan');
  const u = sent[0] && new URL(sent[0]);
  return u && u.hostname === 'testsite.goatcounter.com' && u.pathname === '/count' && u.searchParams.get('e') === 'true' && paths()[0] === 'welcome_choice/scan'
    ? true : `sent: ${sent.join(', ')}`;
});

check('Unknown event names, emails, capitals, spaces or long text never go out', () => {
  seed();
  app.trackUsage('student_name', 'x');
  app.trackUsage('welcome_choice', 'asha@college.edu');
  app.trackUsage('welcome_choice', 'Asha');
  app.trackUsage('welcome_choice', 'data structures');
  app.trackUsage('welcome_choice', 'a'.repeat(25));
  return sent.length === 0 ? true : `sent: ${paths()}`;
});

check('Nothing is sent locally, on other sites, or in automated browsers', () => {
  seed();
  for (const h of ['localhost', '127.0.0.1', 'sanghpalbhakte.github.io', 'claritydesk--pr1-x.web.app']) { location.hostname = h; app.trackUsage('welcome_shown'); }
  location.hostname = 'claritydesk.web.app'; nav.webdriver = true; app.trackUsage('welcome_shown');
  return sent.length === 0 ? true : `sent: ${paths()}`;
});

check('Old Firebase address still counts (students with a desk there)', () => {
  seed(); location.hostname = 'campusos-83365.web.app';
  app.trackUsage('welcome_shown');
  return paths()[0] === 'welcome_shown' ? true : `sent: ${paths()}`;
});

check('Turning it off in Settings stops events and drops waiting ones', () => {
  seed();
  nav.onLine = false; app.trackUsage('welcome_shown'); nav.onLine = true;
  app.onUsageToggle({ checked: false });
  app.trackUsage('scan_started');
  const u = app.loadUsage();
  const offOk = sent.length === 0 && u.optOut && u.queue.length === 0;
  app.onUsageToggle({ checked: true });
  app.trackUsage('scan_started');
  return offOk && paths()[0] === 'scan_started' ? true : `offOk=${offOk} sent=${paths()}`;
});

check('Offline events wait (latest 30 kept) and go out when back online', () => {
  seed();
  nav.onLine = false;
  for (let i = 0; i < 35; i++) app.trackUsage('scan_started');
  app.trackUsage('welcome_choice', 'look');
  const waiting = app.loadUsage().queue;
  nav.onLine = true;
  app.flushUsageQueue();
  return waiting.length === 30 && waiting[29] === 'welcome_choice/look' && sent.length === 30 && app.loadUsage().queue.length === 0
    ? true : `waiting=${waiting.length} sent=${sent.length} left=${app.loadUsage().queue.length}`;
});

// GoatCounter refuses more than 4 a second from one network and browser, and the app cannot see it refuse.
check('Counts made together leave one at a time, spaced so two phones on one Wi-Fi stay under 4 a second', () => {
  seed(); holdWaits = true; location.search = '?ref=reel';
  app.trackAppOpen(); app.trackUsage('welcome_shown');
  location.search = '';
  const first = sent.length, gaps = [];
  while (waits.length) { const [fn, ms] = waits.shift(); const n = sent.length; gaps.push(ms); fn(); if (sent.length > n + 1) return `${sent.length - n} left together`; }
  return first === 1 && gaps.every(ms => ms >= 500) && names().join() === 'app_open/android/browser,ref_visit/reel,first_open/new/reel,welcome_shown'
    ? true : `first=${first} gaps=${gaps} sent=${names()}`;
});

check('Closing the app early loses nothing: the rest leaves at the next open, once each', () => {
  seed(); holdWaits = true;
  app.trackUsage('welcome_shown'); app.trackUsage('welcome_choice', 'scan');
  const kept = app.loadUsage().queue.join();
  waits.length = 0;   // the app is closed before the wait ends
  const reopened = makeApp();
  reopened.flushUsageQueue();
  while (waits.length) waits.shift()[0]();
  app.releaseWait();
  return kept === 'welcome_choice/scan' && paths().join() === 'welcome_shown,welcome_choice/scan' && reopened.loadUsage().queue.length === 0
    ? true : `kept=${kept} sent=${paths()}`;
});

check('A phone with full storage still counts, and never sends the same count twice', () => {
  seed({ cos_usage: JSON.stringify({ firstOpen: '2026-10-27', queue: ['scan_failed'] }) }); holdWaits = true;
  const real = localStorage.setItem, warn = console.warn; localStorage.setItem = () => { throw new Error('full'); }; console.warn = () => {};
  try { app.trackUsage('welcome_shown'); for (let i = 0; i < 5 && waits.length; i++) waits.shift()[0](); app.flushUsageQueue(); }
  finally { localStorage.setItem = real; console.warn = warn; }
  return paths().join() === 'welcome_shown' ? true : `sent=${paths()}`;
});

check('"Came back on a later day" is sent exactly once', () => {
  seed();
  app.trackAppOpen(); app.trackAppOpen();
  NOW += 86400000; app.trackAppOpen();
  NOW += 86400000; app.trackAppOpen();
  const d2 = names().filter(p => p === 'day2_return').length;
  const opens = paths().filter(p => p.startsWith('app_open/')).length;
  return d2 === 1 && opens === 4 ? true : `day2=${d2} opens=${opens}`;
});

check('"Still here after four weeks" is sent once, on the 28th day and not before', () => {
  seed();
  app.trackAppOpen();
  NOW += 27 * 86400000; app.trackAppOpen();
  const early = names().filter(p => p === 'week4_return').length;
  NOW += 86400000; app.trackAppOpen(); app.trackAppOpen();
  NOW += 30 * 86400000; app.trackAppOpen();
  const later = names().filter(p => p === 'week4_return').length;
  return early === 0 && later === 1 ? true : `before day 28: ${early}, total: ${later}`;
});

check('"Marked attendance in two different weeks" needs two weeks, is sent once, and ignores empty days', () => {
  seed();
  app.trackAppOpen();
  const count = () => names().filter(p => p === 'attendance_two_weeks').length;
  store.cos_attendance = JSON.stringify({ '2026-10-27': { a: 'present' }, '2026-10-30': { b: 'absent' } });
  NOW += 86400000; app.trackAppOpen();
  const sameWeek = count();
  store.cos_attendance = JSON.stringify({ '2026-10-27': { a: 'present' }, '2026-11-03': {} });
  app.trackAppOpen();
  const emptyDay = count();
  store.cos_attendance = JSON.stringify({ '2026-10-27': { a: 'present' }, '2026-11-02': { a: 'present' } });
  app.trackAppOpen(); app.trackAppOpen();
  return sameWeek === 0 && emptyDay === 0 && count() === 1 ? true : `sameWeek=${sameWeek} emptyDay=${emptyDay} final=${count()}`;
});

check('A student who already had attendance when counting began is not counted for the habit event', () => {
  seed({
    cos_custom_tasks: JSON.stringify([{ id: 't1', title: 'Lab journal', dueDate: '2026-10-28' }]),
    cos_attendance: JSON.stringify({ '2026-10-20': { a: 'present' }, '2026-10-27': { a: 'present' } })
  });
  app.trackAppOpen(); app.trackAppOpen();
  return !names().includes('attendance_two_weeks') ? true : `sent: ${paths()}`;
});

check('Habit events send only their fixed names and never write attendance', () => {
  seed();
  app.trackAppOpen();
  const att = JSON.stringify({ '2026-10-20': { a: 'present' }, '2026-10-27': { a: 'present' } });
  store.cos_attendance = att;
  NOW += 29 * 86400000; app.trackAppOpen();
  const habit = names().filter(p => p === 'week4_return' || p === 'attendance_two_weeks');
  return habit.length === 2 && store.cos_attendance === att ? true : `habit=${habit} attendanceUnchanged=${store.cos_attendance === att}`;
});

check('App open says the device kind only (android/browser), nothing else', () => {
  seed(); app.trackAppOpen();
  return paths()[0] === 'app_open/android/browser' ? true : `got ${paths()[0]}`;
});

check('A student who already had a desk is not counted as new', () => {
  seed({ cos_custom_tasks: JSON.stringify([{ id: 't1', title: 'Lab journal', dueDate: '2026-10-28' }]) });
  app.trackAppOpen();
  NOW += 86400000; app.trackAppOpen();
  app.trackUsageOnce('firstClass', 'first_class_saved');
  return !names().includes('day2_return') && !names().includes('first_class_saved') ? true : `sent: ${paths()}`;
});

check('First class saved is sent once per device', () => {
  seed();
  app.trackAppOpen();
  app.trackUsageOnce('firstClass', 'first_class_saved'); app.trackUsageOnce('firstClass', 'first_class_saved');
  return names().filter(p => p === 'first_class_saved').length === 1 ? true : `sent: ${paths()}`;
});

check('cos_usage is the only key written', () => {
  seed();
  nav.onLine = false; app.trackUsage('welcome_shown'); nav.onLine = true;
  app.trackAppOpen(); app.trackUsageOnce('firstClass', 'first_class_saved'); app.onUsageToggle({ checked: true });
  const keys = Object.keys(store);
  return keys.length === 1 && keys[0] === 'cos_usage' ? true : `keys: ${keys}`;
});

check('cos_usage never stops the old-address redirect', () => {
  seed({ cos_usage: JSON.stringify({ firstOpen: '2026-10-27', queue: ['welcome_shown'] }) });
  const a = app.addressMoveAction({ hostname: 'campusos-83365.web.app' }, Object.keys(store));
  return a === 'redirect' ? true : `got ${a}`;
});

check('cos_usage is left out of backups and cloud sync', () => {
  const body = (name) => { const i = appSrc.indexOf(`function ${name}(`); return appSrc.slice(i, appSrc.indexOf('\n}\n', i)); };
  const bad = ['exportData', 'pushLocalDataToCloud'].filter(n => /KEY_USAGE|cos_usage/.test(body(n)));
  return bad.length === 0 ? true : `found in ${bad}`;
});

check('The Cloudflare visit beacon obeys the same off switch (cos_usage.optOut)', () => {
  const html = fs.readFileSync(`${ROOT}/index.html`, 'utf8');
  const at = html.indexOf('cfTokens[location.hostname]');
  const guard = html.slice(html.indexOf('var cfOptOut'), html.indexOf('cfBeacon.defer'));
  const ok = /localStorage\.getItem\('cos_usage'\)/.test(guard) && /\.optOut/.test(guard)
    && /cfTokens\[location\.hostname\] && !navigator\.webdriver && !cfOptOut/.test(html) && at > 0;
  return ok ? true : 'beacon is not gated by cos_usage.optOut';
});

check('A content link tag (?ref=reel) is sent once per device', () => {
  seed(); location.search = '?ref=reel';
  app.trackAppOpen(); app.trackAppOpen();
  location.search = '?ref=linkedin'; app.trackAppOpen();
  location.search = '';
  const r = names().filter(p => p.startsWith('ref_visit/'));
  return r.length === 2 && r.includes('ref_visit/reel') && r.includes('ref_visit/linkedin') ? true : `ref events: ${r}`;
});

check('A new student from a reel: the day after says the reel; without a link nothing changes', () => {
  const nextDay = (search) => {
    seed(); location.search = search; app.trackAppOpen(); location.search = '';
    const u = JSON.parse(store.cos_usage); const ref = u.ref || '';
    u.firstOpen = '2026-01-01'; store.cos_usage = JSON.stringify(u); app.trackAppOpen();
    return [ref, names().filter(p => p.startsWith('day2_return')).join()].join(':');
  };
  const got = [nextDay('?ref=shorts'), nextDay(''), nextDay('?ref=evil')].join(' ');
  return got === 'shorts:day2_return/shorts :day2_return :day2_return' ? true : got;
});

check('The WhatsApp link tag is counted', () => {
  seed(); location.search = '?ref=whatsapp'; app.trackAppOpen(); location.search = '';
  return names().includes('ref_visit/whatsapp') ? true : `${names()}`;
});

check('A student who already had a desk is never counted for a reel', () => {
  seed({ cos_custom_tasks: JSON.stringify([{ id: 't1', title: 'Lab journal', dueDate: '2026-10-28' }]) });
  location.search = '?ref=reel'; app.trackAppOpen(); location.search = '';
  return !JSON.parse(store.cos_usage).ref && names().includes('ref_visit/reel') ? true : store.cos_usage;
});

check('The start screen sends only fixed names', () => {
  const lazy = fs.readFileSync(`${ROOT}/start-link.js`, 'utf8');
  const tracked = [...new Set([...lazy.matchAll(/deps\.track\('([a-z_]+)'/g)].map(m => m[1]))];
  const choices = [...lazy.matchAll(/data-do="([a-z]+)"/g)].map(m => m[1]);
  seed(); for (const c of choices) app.trackUsage('start_choice', c); app.trackUsage('start_shown', 'inapp');
  return tracked.sort().join() === 'start_choice,start_shown' && choices.length && paths().length === choices.length + 1 ? true : `${tracked} ${paths()}`;
});

check('An unknown or hand-typed ?ref value sends nothing', () => {
  seed();
  for (const q of ['?ref=evil', '?ref=Reel%20x', '?ref=', '?ref=../x', '?x=1']) { location.search = q; app.trackAppOpen(); }
  location.search = '';
  return !paths().some(p => p.startsWith('ref_visit/')) ? true : `sent: ${paths()}`;
});

check('First open says new or existing, once per device', () => {
  seed(); app.trackAppOpen(); app.trackAppOpen();
  const a = names().filter(p => p.startsWith('first_open/'));
  seed({ cos_custom_tasks: JSON.stringify([{ id: 't1', title: 'Lab journal', dueDate: '2026-10-28' }]) });
  app.trackAppOpen();
  const b = names().filter(p => p.startsWith('first_open/'));
  return a.length === 1 && a[0] === 'first_open/new' && b.length === 1 && b[0] === 'first_open/existing' ? true : `new=${a} existing=${b}`;
});

check('Every event that can be sent is a fixed lowercase path', () => {
  seed();
  for (const [n, p] of [['welcome_shown'], ['welcome_choice', 'self'], ['scan_review_shown', 'under30s'], ['scan_failed', 'over60s'], ['signin_started', 'google', 'inapp'], ['signin_done', 'email_link']]) app.trackUsage(n, ...(p ? [p] : []));
  app.trackUsage('signin_started', 'password_new', 'browser');
  return paths().every(p => /^[a-z0-9_/-]+$/.test(p)) && sent.length === 7 ? true : `sent: ${paths()}`;
});

check('Every event is wired to the screen it measures', () => {
  const need = {
    welcome_shown: "trackUsage('welcome_shown')",
    'welcome_choice scan/manual/self/look': ["'welcome_choice', 'scan'", "'welcome_choice', 'manual'", "'welcome_choice', 'self'", "'welcome_choice', 'look'"],
    scan: ["trackUsage('scan_started')", "trackUsage('scan_review_shown'", "trackUsage('scan_failed'"],
    first_steps: ["trackUsageOnce('firstClass', 'first_class_saved', u.ref)", '  try { trackFirstSteps(); }'],
    signin: ["'signin_started', 'google'", "'signin_started', 'email_link'", "'signin_started', create ? 'password_new' : 'password'", "'signin_done', 'google'", "'signin_done', 'email_link'", "'signin_done', 'password'"],
    app_open: 'try { trackAppOpen(); }',
    week4_return: "trackUsageOnce('week4', 'week4_return', u.ref)",
    attendance_two_weeks: "trackUsageOnce('attTwoWeeks', 'attendance_two_weeks')",
    look_button: 'onclick="onboardingLookAround()"',
    settings_toggle: 'onchange="onUsageToggle(this)"',
    online_flush: 'flushUsageQueue();\n  });',
    week_on_return: "try { if (!document.hidden) trackWeekActive(); }"
  };
  const missing = Object.entries(need).flatMap(([k, v]) => [].concat(v).filter(s => !appSrc.includes(s)).map(s => `${k}: ${s}`));
  return missing.length === 0 ? true : missing.join('; ');
});

// ── First steps of a new student ─────────────────────────────
const STEPS = ['setup_started', 'first_class_saved', 'first_mark_saved', 'first_task_saved', 'reminders_on', 'day7_return', 'app_installed'];
const steps = () => names().filter(p => STEPS.includes(p.split('/')[0]));
const DESK = {
  cos_custom_timetable: JSON.stringify({ 1: [{ time: '10:00', end: '11:00', subject: 'Maths', type: 'lecture', batches: [] }], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] }),
  cos_attendance: JSON.stringify({ '2026-10-27': { maths: 'attended' } }),
  cos_custom_tasks: JSON.stringify([{ id: 't1', title: 'Lab journal', dueDate: '2026-10-30' }]),
  cos_notif_prefs: JSON.stringify({ enabled: true })
};
const allow = (permission) => { globalThis.Notification = { permission }; };

check('A new student: setup, first class, first mark, first task and reminders are each sent once', () => {
  seed(); allow('default');
  app.trackAppOpen(); app.trackFirstSteps();
  const empty = steps().length;
  app.trackUsage('welcome_choice', 'manual'); app.trackUsage('welcome_choice', 'scan');
  const tapped = steps().join();
  Object.assign(store, DESK); allow('granted');
  for (let i = 0; i < 3; i++) app.trackFirstSteps();
  const got = steps().sort().join();
  return empty === 0 && tapped === 'setup_started' && got === 'first_class_saved,first_mark_saved,first_task_saved,reminders_on,setup_started'
    ? true : `empty=${empty} tapped=${tapped} got=${got}`;
});

check('Looking around, the example day or logging in is not "started setup"', () => {
  seed(); app.trackAppOpen();
  for (const c of ['look', 'explore', 'explore_own', 'sample', 'login']) app.trackUsage('welcome_choice', c);
  for (const c of ['walk', 'login', 'chrome', 'copy', 'stay', 'open', 'add', 'example']) app.trackUsage('start_choice', c);
  return steps().length === 0 ? true : `sent: ${steps()}`;
});

check('Every real way in counts as "started setup"', () => {
  const ways = [...['scan', 'photo', 'paste', 'manual', 'task', 'self'].map(c => ['welcome_choice', c]), ...['photo', 'type', 'task'].map(c => ['start_choice', c]), ['timetable_link_opened'], ['scan_started']];
  const missed = ways.filter(w => { seed(); app.trackAppOpen(); app.trackUsage(...w); return steps().join() !== 'setup_started'; });
  return missed.length === 0 ? true : `missed: ${missed.join(' ')}`;
});

check('A desk filled from another page still counts setup, so no step is larger than the one before', () => {
  seed(); allow('default'); app.trackAppOpen();
  store.cos_custom_tasks = DESK.cos_custom_tasks; app.trackFirstSteps();
  return steps().sort().join() === 'first_task_saved,setup_started' ? true : `sent: ${steps()}`;
});

check('Reminders wanted but not allowed by the phone are not counted', () => {
  const left = ['default', 'denied'].filter(p => { seed(); allow(p); app.trackAppOpen(); store.cos_notif_prefs = DESK.cos_notif_prefs; app.trackFirstSteps(); return steps().length; });
  delete globalThis.Notification;
  seed(); app.trackAppOpen(); store.cos_notif_prefs = DESK.cos_notif_prefs; app.trackFirstSteps();
  return left.length === 0 && steps().length === 0 ? true : `sent for: ${left} ${steps()}`;
});

check('A current student sends none of the first steps: not with a desk, not after an earlier version', () => {
  allow('granted');
  const later = () => { app.trackAppOpen(); app.trackUsage('welcome_choice', 'scan'); app.trackFirstSteps(); NOW += 8 * 86400000; app.trackAppOpen(); return steps().join(); };
  seed(DESK); const withDesk = later();
  seed({ ...DESK, cos_usage: JSON.stringify({ firstOpen: '2026-10-05', day2: true, once: { firstClass: true }, queue: [] }) }); const older = later();
  return withDesk === '' && older === '' ? true : `desk=${withDesk} older=${older}`;
});

check('"Came back after a week" is sent once, on the 7th day and not before', () => {
  seed(); app.trackAppOpen();
  NOW += 6 * 86400000; app.trackAppOpen(); const early = steps().length;
  NOW += 86400000; app.trackAppOpen(); app.trackAppOpen(); NOW += 5 * 86400000; app.trackAppOpen();
  return early === 0 && steps().join() === 'day7_return' ? true : `early=${early} got=${steps()}`;
});

check('Opened from the home screen is counted once; an iPhone copy is not a second new student', () => {
  const phone = (ua, platform) => { Object.assign(nav, { userAgent: ua, platform }); };
  const was = { ua: nav.userAgent, platform: nav.platform };
  const run = () => { seed(); app.trackAppOpen(); nav.standalone = true; app.trackAppOpen(); app.trackAppOpen(); nav.standalone = false; return names().filter(p => /^(first_open|app_installed)/.test(p)).join(); };
  const android = run();
  phone('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) Version/26.0 Safari/604.1', 'iPhone');
  seed(); nav.standalone = true; app.trackAppOpen(); nav.standalone = false;
  const copy = names().filter(p => /^(first_open|app_installed)/.test(p)).join();
  phone(was.ua, was.platform);
  return android === 'first_open/new,app_installed' && copy === 'first_open/home_screen,app_installed' ? true : `android=${android} iphone=${copy}`;
});

check('A new student from a reel says so on every step, from the first open on', () => {
  seed(); allow('granted'); location.search = '?ref=reel'; app.trackAppOpen(); location.search = '';
  Object.assign(store, DESK); app.trackFirstSteps();
  NOW += 28 * 86400000; app.trackAppOpen();
  const mine = names().filter(p => /^(first_open|day2_return|week4_return)/.test(p)).concat(steps());
  return mine.length === 9 && mine.every(p => p.endsWith('/reel')) ? true : `sent: ${mine}`;
});

check('Switched off, no first step goes out; on or off, the desk is never changed', () => {
  const desk = () => Object.keys(DESK).map(k => store[k]).join('|');
  seed(); allow('granted'); app.trackAppOpen(); Object.assign(store, DESK); const before = desk();
  app.onUsageToggle({ checked: false }); sent.length = 0;
  app.trackFirstSteps(); app.trackUsage('welcome_choice', 'scan'); NOW += 8 * 86400000; app.trackAppOpen();
  const offSent = sent.length;
  app.onUsageToggle({ checked: true }); app.trackFirstSteps();
  delete globalThis.Notification;
  return offSent === 0 && steps().length > 0 && desk() === before ? true : `off=${offSent} on=${steps()} same=${desk() === before}`;
});

// ── Weekly active students ───────────────────────────────────
const TASKS = { cos_custom_tasks: JSON.stringify([{ id: 't1', title: 'Lab journal', dueDate: '2027-01-08' }]) };
const TT = { 1: [{ time: '10:00', end: '11:00', subject: 'Maths', type: 'lecture', batches: [] }], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
const openOn = (day) => { NOW = new RealDate(`${day}T10:00:00+05:30`).getTime(); app.trackAppOpen(); };
const weeks = () => paths().filter(p => p.startsWith('week_active/'));

check('One open day in a week counts nothing; the second counts once; a third adds nothing', () => {
  seed(TASKS);
  openOn('2026-10-27'); openOn('2026-10-27');
  const one = weeks().length;
  openOn('2026-10-29');
  const two = weeks().length;
  openOn('2026-10-30'); openOn('2026-10-30');
  return one === 0 && two === 1 && weeks().length === 1 ? true : `after day1=${one} day2=${two} day3=${weeks().length}`;
});

check('A second day with no timetable and no task counts nothing until there is one', () => {
  seed();
  openOn('2026-10-27'); openOn('2026-10-28');
  const empty = weeks().length;
  Object.assign(store, TASKS);
  app.trackWeekActive(); app.trackWeekActive();
  return empty === 0 && weeks().length === 1 ? true : `empty=${empty} after=${weeks()}`;
});

check('A saved timetable alone (no tasks) is enough', () => {
  seed({ cos_custom_timetable: JSON.stringify(TT) });
  openOn('2026-10-27'); openOn('2026-10-28');
  return weeks().length === 1 ? true : `sent: ${paths()}`;
});

check('Wed 30 Dec 2026 and Fri 1 Jan 2027 are the same week', () => {
  seed(TASKS);
  openOn('2026-12-30'); openOn('2027-01-01');
  const w = app.loadUsage().week;
  return weeks().length === 1 && w.start === '2026-12-28' ? true : `sent=${weeks()} start=${w && w.start}`;
});

check('Sunday then Monday are different weeks: nothing sent', () => {
  seed(TASKS);
  openOn('2026-11-01'); openOn('2026-11-02');
  return weeks().length === 0 ? true : `sent: ${weeks()}`;
});

check('Age is calendar weeks since the first open: w1, w2, then w5plus', () => {
  seed(TASKS);
  openOn('2026-10-27'); openOn('2026-10-28');
  openOn('2026-11-02'); openOn('2026-11-03');
  openOn('2026-11-16'); openOn('2026-11-17');
  openOn('2026-11-23'); openOn('2026-11-24');
  openOn('2027-02-01'); openOn('2027-02-02');
  const got = weeks().map(p => shape(p).split('/')[2]).join(',');
  return got === 'w1,w2,w4,w5plus,w5plus' ? true : `got ${got}`;
});

check('No link saved counts as other', () => {
  seed(TASKS);
  openOn('2026-10-27'); openOn('2026-10-28');
  return /^week_active\/other\/w1\/[a-z0-9]{4}$/.test(weeks()[0] || '') ? true : `sent: ${weeks()}`;
});

for (const [how, started] of [['A normal save', false], ['A new-semester save', true]]) {
  check(`${how} from a Timetable link is counted once, and weeks then count as link/w1`, () => {
    seed(TASKS);
    openOn('2026-10-12');
    NOW = new RealDate('2026-10-27T10:00:00+05:30').getTime();
    for (let i = 0; i < 2; i++) {
      app.setLink({ date: '2026-10-20', groups: [] });
      try { app.commitExtractedTimetable(JSON.parse(JSON.stringify(TT)), [], false, started); } catch (e) { /* screen drawing needs a real page */ }
    }
    const saved = paths().filter(p => p.startsWith('timetable_link_saved'));
    openOn('2026-10-28');
    openOn('2026-10-29');
    return saved.length === 1 && app.loadUsage().linkSaved === '2026-10-27' && shape(weeks()[0] || '') === 'week_active/link/w1'
      ? true : `saved=${saved} linkSaved=${app.loadUsage().linkSaved} week=${weeks()}`;
  });
}

check('A save that did not come from a link is not counted', () => {
  seed(TASKS);
  app.setLink(null);
  try { app.commitExtractedTimetable(JSON.parse(JSON.stringify(TT)), [], false); } catch (e) { /* screen drawing needs a real page */ }
  return !paths().some(p => p.startsWith('timetable_link_saved')) && !app.loadUsage().linkSaved ? true : `sent: ${paths()}`;
});

check('Two identical phones send different paths for the same event', () => {
  const out = [];
  for (const name of SPLIT) {
    seed(); app.trackUsage(name); app.trackUsage(name);
    const [a, b] = paths();
    if (!new RegExp(`^${name}/[a-z0-9]{4}$`).test(a || '') || a === b) out.push(`${name}: ${a} ${b}`);
  }
  seed(); app.trackUsage('welcome_shown');
  if (paths()[0] !== 'welcome_shown') out.push(`other events changed: ${paths()}`);
  return out.length === 0 ? true : out.join('; ');
});

check('A waiting event keeps the same path when it goes out later', () => {
  seed();
  nav.onLine = false; app.trackUsage('timetable_link_opened');
  const waiting = app.loadUsage().queue[0];
  nav.onLine = true; app.flushUsageQueue();
  return /^timetable_link_opened\/[a-z0-9]{4}$/.test(waiting || '') && paths()[0] === waiting ? true : `waiting=${waiting} sent=${paths()}`;
});

check('Opted out: nothing sent, and no week data kept', () => {
  seed(TASKS);
  openOn('2026-10-27');
  app.onUsageToggle({ checked: false });
  const cleared = !app.loadUsage().week;
  sent.length = 0;
  openOn('2026-10-28');
  app.setLink({ date: '2026-10-20', groups: [] });
  try { app.commitExtractedTimetable(JSON.parse(JSON.stringify(TT)), [], false); } catch (e) { /* screen drawing needs a real page */ }
  const u = app.loadUsage();
  return cleared && sent.length === 0 && !u.week && !u.linkSaved ? true : `cleared=${cleared} sent=${paths()} week=${JSON.stringify(u.week)} linkSaved=${u.linkSaved}`;
});

check('An older cos_usage without the new fields loads and keeps what it had', () => {
  seed({ ...TASKS, cos_usage: JSON.stringify({ firstOpen: '2026-10-05', day2: true, once: { firstClass: true }, queue: [] }) });
  const u = app.loadUsage();
  openOn('2026-10-27'); openOn('2026-10-28');
  return u.linkSaved === '' && u.week === null && u.firstOpen === '2026-10-05' && u.once.firstClass && shape(weeks()[0] || '') === 'week_active/other/w4'
    ? true : `loaded=${JSON.stringify(u)} week=${weeks()}`;
});

console.log('\n========================================');
console.log(`USAGE COUNTS: ${passed}/${total} passed`);
console.log('========================================');
if (errors.length) process.exit(1);