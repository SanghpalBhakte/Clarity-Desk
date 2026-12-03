// ==================================================================
// Clarity Desk: "LAST ERP SCAN: N DAYS AGO" (Subject Hubs)
// ==================================================================
// Locked down here:
//  - erpScanStaleDays() returns the age in days of the newest ERP scan
//    (photo or typed counts) only when it is 14+ days old AND at least
//    one class was marked on a later date; otherwise null;
//  - no scan, undated scans, self-study students and a break with no
//    marks since all get null (no nagging during exams or holidays);
//  - reading it writes nothing to storage;
//  - the Subjects screen shows one notice at a time: duplicates first,
//    then "set your attendance", then this line.
// ==================================================================
process.env.TZ = 'Asia/Kolkata';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

const RealDate = Date;
const NOW = new RealDate('2026-10-14T10:20:00+05:30').getTime();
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
globalThis.setTimeout = () => 0;
globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.window = globalThis;
let domCache = {};
const MISSING = new Set();
const domStub = (id) => MISSING.has(id) ? null : (domCache[id] ||= { id, style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, remove() {}, focus() {}, value: '', textContent: '', innerHTML: '', className: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null });
const appended = [];
globalThis.document = {
  getElementById: domStub,
  querySelector: () => null,
  querySelectorAll: () => [],
  activeElement: null, hidden: false,
  addEventListener() {}, removeEventListener() {},
  createElement: (tag) => ({ tagName: tag, style: {}, classList: { add() {}, remove() {} }, appendChild() {}, remove() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }),
  body: { appendChild: (x) => appended.push(x) }, documentElement: { setAttribute() {}, getAttribute: () => null, style: {} }
};
const sent = [];
Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (Linux; Android 13) Chrome/120', onLine: true, webdriver: false, sendBeacon: (u) => { sent.push(u); return true; } }, configurable: true, writable: true });
Object.defineProperty(globalThis, 'location', { value: { hostname: 'claritydesk.web.app', search: '', hash: '' }, configurable: true, writable: true });

const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: '', batch: '', roll: '' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = []; const QUICK_LINKS = []; const DEV_UPDATES = []; const NOTICES = [];
`);
const makeApp = () => new Function(`${code}\n return { erpScanStaleDays };`)();

function seed(extra = {}) {
  for (const k of Object.keys(store)) delete store[k];
  domCache = {}; appended.length = 0; sent.length = 0;
  for (const [k, v] of Object.entries(extra)) store[k] = typeof v === 'string' ? v : JSON.stringify(v);
}

let total = 0, passed = 0; const errors = [];
function check(name, fn) {
  total++;
  try {
    const res = fn();
    if (res === true) { passed++; console.log(`✓ [PASS] ${name}`); }
    else { errors.push({ name, error: res }); console.error(`✗ [FAIL] ${name}: ${res}`); }
  } catch (err) { errors.push({ name, error: err.message }); console.error(`✗ [ERROR] ${name}: ${err.stack}`); }
}

// Today is 2026-10-14 (IST). 2026-09-28 is 16 days earlier.
const scan = (iso) => ({ subjectName: 'DBMS', present: 20, absent: 5, leave: 0, updatedAt: iso });
const marked = (date) => ({ [date]: { 'DBMS_1000': 'present' } });

console.log('==================================================================');
console.log('Clarity Desk: ERP scan nudge');
console.log('==================================================================');

check('No ERP scan: nothing to nudge', () => {
  seed({ cos_attendance: marked('2026-10-10') });
  const d = makeApp().erpScanStaleDays();
  return d === null ? true : `got ${d}`;
});

check('Scan 16 days old and a class marked since: 16', () => {
  seed({ cos_attendance_baseline: { DBMS: scan('2026-09-28T10:00:00+05:30') }, cos_attendance: marked('2026-10-10') });
  const d = makeApp().erpScanStaleDays();
  return d === 16 ? true : `got ${d}`;
});

check('Scan 16 days old but nothing marked since (exam break): no nudge', () => {
  seed({ cos_attendance_baseline: { DBMS: scan('2026-09-28T10:00:00+05:30') }, cos_attendance: marked('2026-09-20') });
  const d = makeApp().erpScanStaleDays();
  return d === null ? true : `got ${d}`;
});

check('A class marked on the scan day itself does not count as since', () => {
  seed({ cos_attendance_baseline: { DBMS: scan('2026-09-28T10:00:00+05:30') }, cos_attendance: marked('2026-09-28') });
  const d = makeApp().erpScanStaleDays();
  return d === null ? true : `got ${d}`;
});

check('Scan 13 days old: no nudge yet; 14 days old: nudge', () => {
  seed({ cos_attendance_baseline: { DBMS: scan('2026-10-01T10:00:00+05:30') }, cos_attendance: marked('2026-10-10') });
  const a = makeApp().erpScanStaleDays();
  seed({ cos_attendance_baseline: { DBMS: scan('2026-09-30T10:00:00+05:30') }, cos_attendance: marked('2026-10-10') });
  const b = makeApp().erpScanStaleDays();
  return a === null && b === 14 ? true : `13 days -> ${a}, 14 days -> ${b}`;
});

check('The newest scan decides, even when another subject was scanned long ago', () => {
  seed({ cos_attendance_baseline: { DBMS: scan('2026-08-01T10:00:00+05:30'), CN: { ...scan('2026-10-09T10:00:00+05:30'), subjectName: 'CN' } }, cos_attendance: marked('2026-10-12') });
  const d = makeApp().erpScanStaleDays();
  return d === null ? true : `got ${d}`;
});

check('Scans with no date are ignored', () => {
  seed({ cos_attendance_baseline: { DBMS: { subjectName: 'DBMS', present: 20, absent: 5 } }, cos_attendance: marked('2026-10-10') });
  const d = makeApp().erpScanStaleDays();
  return d === null ? true : `got ${d}`;
});

check('Self-study students never see it', () => {
  seed({ cos_profile: { studyMode: 'self' }, cos_attendance_baseline: { DBMS: scan('2026-09-28T10:00:00+05:30') }, cos_attendance: marked('2026-10-10') });
  const d = makeApp().erpScanStaleDays();
  return d === null ? true : `got ${d}`;
});

check('Reading it writes nothing to storage', () => {
  seed({ cos_attendance_baseline: { DBMS: scan('2026-09-28T10:00:00+05:30') }, cos_attendance: marked('2026-10-10') });
  const before = JSON.stringify(store);
  makeApp().erpScanStaleDays();
  return JSON.stringify(store) === before ? true : 'storage changed';
});

check('Subjects shows one notice at a time: duplicates, then set attendance, then the ERP line', () => {
  const i = appSrc.indexOf('onclick="showDeclutterDeskModal()"><span>Duplicate subject cards found');
  const chain = appSrc.slice(i, appSrc.indexOf('<div class="sj-body', i));
  const a = chain.indexOf('showDeclutterDeskModal'), b = chain.indexOf(': anyMissingBaseline ?'), c = chain.indexOf(': erpStaleDays ?');
  return i > 0 && a > 0 && a < b && b < c && chain.includes('Last ERP scan: ${erpStaleDays} days ago') ? true : `order ${a}, ${b}, ${c}`;
});

console.log('\n========================================');
console.log(`ERP SCAN NUDGE: ${passed}/${total} passed`);
console.log('========================================');
if (errors.length) process.exit(1);
