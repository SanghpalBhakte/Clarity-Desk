// Crash counts (the cd-crash-count script in index.html): says where in the code the app broke,
// never what the error said (it could hold something a student typed), and obeys the same switch,
// sites and queue as the other anonymous counts.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'app.js'), 'utf8');
const src = (html.match(/<script id="cd-crash-count">([\s\S]*?)<\/script>/) || [, ''])[1];
const PIN = 'https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@' + 'a'.repeat(40);
const SITE = 'https://claritydesk.web.app';

let failed = 0;
function check(name, fn) {
  let r; try { r = fn(); } catch (err) { r = err.stack; }
  if (r === true) console.log(`✓ ${name}`); else { failed++; console.log(`✗ [FAIL] ${name}: ${r}`); }
}

function phone({ host = 'claritydesk.web.app', usage, webdriver = false, onLine = true, page = 'subjects', ready = true, hidden = false } = {}) {
  const on = {}, sent = [], store = usage === undefined ? {} : { cos_usage: typeof usage === 'string' ? usage : JSON.stringify(usage) }, timers = [];
  const window = { addEventListener: (t, fn) => { on[t] = fn; } };
  const nav = { webdriver, onLine, sendBeacon: (u) => { sent.push(u); return true; } };
  const state = { ready };
  vm.runInNewContext(src, {
    window, navigator: nav, location: { hostname: host, host, origin: `https://${host}` }, JSON, Math, encodeURIComponent,
    localStorage: { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = v; } },
    performance: { getEntriesByName: () => (state.ready ? [{}] : []) },
    setTimeout: (fn, ms) => timers.push([fn, ms]),
    document: { visibilityState: hidden ? 'hidden' : 'visible', querySelector: (s) => (s.includes('section-page') ? { dataset: { page } } : { src: `https://${host}/firebase-config.js?v=367` }) }
  });
  const crash = (file, line, col, error = new TypeError("Cannot read 'Riya 9876543210'")) => on.error({ filename: file, lineno: line, colno: col, message: String(error), error });
  const reject = (name, message, stack) => on.unhandledrejection({ reason: { name, message, stack } });
  return { crash, reject, sent, store, nav, state, timers, paths: () => sent.map((u) => decodeURIComponent(new URL(u).searchParams.get('p'))) };
}

check('it runs before the app file, so a crash while starting is counted', () => src && html.indexOf('id="cd-crash-count"') < html.indexOf('<script type="module"') ? true : 'missing or too late');
check('same sites and GoatCounter code as the other counts', () => {
  const hosts = app.match(/const USAGE_HOSTS = \[([^\]]*)\]/)[1].replace(/\s/g, ''), code = app.match(/GOATCOUNTER_CODE = '([^']*)'/)[1];
  const mine = (src.match(/live = \[([^\]]*)\]/) || [, ''])[1].replace(/\s/g, '');
  return mine === hosts && src.includes(`https://${code}.goatcounter.com/count?e=true&p=`) ? true : mine;
});
check('a crash says the version, the open page and the place, and nothing else', () => {
  const p = phone(); p.crash(`${PIN}/app.min.js`, 7, 52001);
  return p.paths().join() === 'app_crash/v367/subjects/app-min/7-52001' && !/riya|9876|cannot/i.test(p.sent.join()) ? true : p.sent.join();
});
check('before the app has started, the page is "start"', () => {
  const p = phone({ ready: false }); p.crash(`${PIN}/app.min.js`, 7, 1);
  return p.paths().join() === 'app_crash/v367/start/app-min/7-1' ? true : p.paths().join();
});
check('this site\'s own copies and the page itself are named too', () => {
  const p = phone(); p.crash(`${SITE}/app.js?v=367`, 90, 4); p.crash(`${SITE}/?ref=reel#t=SECRET`, 510, 9); p.crash(`${SITE}/vendor/jszip.min.js`, 1, 2);
  return p.paths().map((x) => x.split('/').slice(3).join('/')).join() === 'app/90-4,page/510-9,jszip-min/1-2' ? true : p.paths().join();
});
check('every part fits the rule the other counts use', () => {
  const p = phone({ page: 'Ünusual Page NAME that is very very long' }); p.crash(`${PIN}/a-very-long-file-name-that-goes-on.min.js`, 1234567, 7654321);
  return p.paths()[0].split('/').every((x) => /^[a-z0-9_-]{1,24}$/.test(x)) ? true : p.paths()[0];
});
check('the same place counts once, and at most 3 places per opening', () => {
  const p = phone(); for (let i = 0; i < 5; i++) p.crash(`${PIN}/app.min.js`, 7, 1);
  if (p.sent.length !== 1) return `same place sent ${p.sent.length}`;
  for (let i = 2; i < 9; i++) p.crash(`${PIN}/app.min.js`, 7, i);
  return p.sent.length === 3 ? true : `sent ${p.sent.length}`;
});
check('not ours: browser add-ons, other sites, and notices with no error', () => {
  const p = phone(); p.crash('chrome-extension://abc/app.js', 1, 1); p.crash('https://www.gstatic.com/firebasejs/x.js', 1, 1); p.crash('', 0, 0);
  p.crash('https://evil.test/claritydesk.web.app/app.js', 1, 1); p.crash(`${SITE}.evil.test/app.js`, 1, 1);
  p.crash(`${SITE}/`, 0, 0, null);   // "ResizeObserver loop" has no error object
  return p.sent.length === 0 ? true : p.paths().join();
});
check('a code mistake in the background counts; a lost connection does not', () => {
  const p = phone(), at = `x\n    at f (https://www.gstatic.com/firebasejs/y.js:1:2)\n    at go (${PIN}/vault-ui.js:88:12)`;
  for (const m of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.', 'Failed to fetch dynamically imported module: x', 'Importing a module script failed.', 'error loading dynamically imported module']) p.reject('TypeError', m, at);
  p.reject('AbortError', 'The play() request was interrupted', at); p.reject('Error', 'The timetable reader could not load.', at); p.reject('TypeError', 'x is undefined', 'at z (chrome-extension://q/a.js:1:1)');
  if (p.sent.length) return `counted ${p.paths()}`;
  p.reject('TypeError', "Cannot read properties of undefined (reading 'x')", at);
  p.reject('ReferenceError', "Can't find variable: q", `go@${PIN}/app.min.js:7:33`);   // Safari's way of writing it
  return p.paths().map((x) => x.split('/').slice(3).join('/')).join() === 'vault-ui/88-12,app-min/7-33' ? true : p.paths().join();
});
check('a real mistake still counts when a name in it says load, import, fetch or network', () => {
  const out = ['loadSyllabus is not a function', "Cannot read properties of undefined (reading 'importance')", 'fetchNotices is not defined', "undefined is not an object (evaluating 'x.networkState')"].map((m, i) => { const p = phone(); p.reject('TypeError', m, `at f (${PIN}/app.min.js:7:${i + 1})`); return p.sent.length; });
  return out.join() === '1,1,1,1' ? true : out.join();
});
check('switched off, on another site or in a robot browser: nothing sent or saved', () => {
  const ps = [phone({ usage: { optOut: true } }), phone({ host: 'localhost' }), phone({ webdriver: true })];
  const before = ps.map((p) => JSON.stringify(p.store));
  ps.forEach((p) => p.crash(`${PIN}/app.min.js`, 7, 1));
  return ps.every((p, i) => !p.sent.length && JSON.stringify(p.store) === before[i]) ? true : JSON.stringify(ps.map((p) => p.paths()));
});
check('offline: waits in the same list as the other counts, and nothing else there changes', () => {
  const old = { firstOpen: '2026-10-01', once: { a: true }, queue: Array.from({ length: 30 }, (_, i) => `e${i}`) };
  const p = phone({ onLine: false, usage: old }); p.crash(`${PIN}/app.min.js`, 7, 1);
  const u = JSON.parse(p.store.cos_usage);
  return !p.sent.length && u.queue.length === 30 && u.queue[29] === 'app_crash/v367/subjects/app-min/7-1' && u.queue[0] === 'e1' && u.firstOpen === old.firstOpen && u.once.a ? true : p.store.cos_usage;
});
check('unreadable saved settings do not stop it or cause another crash', () => {
  const p = phone({ usage: '{oops' }); p.crash(`${PIN}/app.min.js`, 7, 1);
  const q = phone(); q.nav.sendBeacon = () => { throw new Error('blocked'); }; q.crash(`${PIN}/app.min.js`, 7, 1); q.crash(undefined, undefined, undefined, undefined);
  return p.sent.length === 1 ? true : 'not sent';
});
check('an app that never opened counts once, but not in a hidden tab or when it did open', () => {
  const out = [{ ready: false }, { ready: true }, { ready: false, hidden: true }].map((o) => { const p = phone(o); if (p.timers.length !== 1 || p.timers[0][1] < 20000) return 'no timer'; p.timers[0][0](); return p.paths().join(); });
  return out.join('|') === 'app_crash/v367/start/not_open||' ? true : out.join('|');
});
check('Settings says crashes are counted', () => /Visits, crashes, page speed and first steps/.test(app) && /where the app’s code broke, never what was on your screen/.test(app) ? true : 'the wording is missing');

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('All crash count checks passed.');
