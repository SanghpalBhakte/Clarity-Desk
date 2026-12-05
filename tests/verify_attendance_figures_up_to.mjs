// ==================================================================
// Clarity Desk: "FIGURES UP TO" ON ERP SCANS AND PORTAL COUNTS (#536)
// ==================================================================
// Each ERP scan / Portal counts baseline carries figuresUpTo: the last day
// its numbers include. Marks for classes after that day count on top; a
// class on or before it is already in the figures. Baselines saved before
// the date existed keep the old rule (a class that started before the save
// moment is covered), so nobody's numbers move. Fake clock; course names
// and codes follow the master QA handoff (ERP A: CD101 18/24, CD102 7/10).
// ==================================================================
process.env.TZ = 'Asia/Kolkata';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { withScanners } from './lazy-modules.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

// ── Controllable clock: Wednesday 14 Oct 2026, 15:00 IST ─────────────
const RealDate = Date;
const NOW = new RealDate('2026-10-14T15:00:00+05:30').getTime();
class FakeDate extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(NOW); }
  static now() { return NOW; }
}
globalThis.Date = FakeDate;

// ── Browser stubs (same pattern as the other verify_* files) ──────────
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; },
  clear: () => { for (const k of Object.keys(store)) delete store[k]; }
};
globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.window = globalThis;
const domStub = (id) => ({ id, style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, remove() {}, focus() {}, value: '', textContent: '', innerHTML: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null });
globalThis.document = {
  getElementById: domStub, querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {},
  createElement: (tag) => ({ tagName: tag, style: {}, classList: { add() {}, remove() {} }, appendChild() {}, remove() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }),
  body: { appendChild() {} }, documentElement: { setAttribute() {}, getAttribute: () => null, style: {} }
};

const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: 'Test Student', batch: 'A1', roll: '101' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = []; const NOTICES = []; const QUICK_LINKS = []; const DEV_UPDATES = [];
`);
const app = new Function(`${withScanners(code)}\n return { baselineClassTypeFor, getSubjectList, getSubjectAttendance, getOverallAttendance, marksAlreadyInScan, alreadyInScanText, isFiguresUpTo, figuresUpToDefault, generateDeclutterPlan, deskBackupSnapshot, deskCloudCopy, DESK_DATASETS, KEY_ATTENDANCE_BASELINE, attendanceKeyFor };`)();

// Monday, Wednesday and Friday: CD101 10:00-11:00, CD102 (lab) 11:00-13:00.
const CLASSES = [
  { subject: 'Discrete Mathematics', code: 'CD101', time: '10:00', end: '11:00', type: 'Lecture' },
  { subject: 'Computer Networks Laboratory', code: 'CD102', time: '11:00', end: '13:00', type: 'Lab' }
];
const TT = { 0: [], 1: CLASSES, 2: [], 3: CLASSES, 4: [], 5: CLASSES, 6: [] };
const K101 = 'CD101_1000', K102 = 'CD102_1100';

function seed({ baselines = {}, marks = {}, mode = 'v2' } = {}) {
  for (const k of Object.keys(store)) delete store[k];
  store.cos_attendance = JSON.stringify(marks);
  store.cos_attendance_baseline = JSON.stringify(baselines);
  store.cos_attendance_live = '{}';
  store.cos_custom_timetable = JSON.stringify(TT);
  store.cos_timetable_choice = JSON.stringify('custom');
  store.cos_att_v2_state = JSON.stringify({ mode, decidedAt: '2026-10-01T00:00:00.000Z' });
}
// Saved today at 15:00, after both of today's classes started.
const SAVED = '2026-10-14T09:30:00.000Z';
const base = (name, code, present, absent, figuresUpTo, updatedAt = SAVED) => ({
  subjectName: name, subjectCode: code, present, absent, leave: 0, notEntered: 0, totalSessions: 60, updatedAt,
  ...(figuresUpTo ? { figuresUpTo } : {})
});
const erpA = (upTo, updatedAt) => ({
  CD101: base('Discrete Mathematics', 'CD101', 18, 6, upTo, updatedAt),
  CD102: base('Computer Networks Laboratory', 'CD102', 7, 3, upTo, updatedAt)
});
const todayBoth = { '2026-10-14': { [K101]: 'attended', [K102]: 'attended' } };
const CODE = { 'Discrete Mathematics': 'CD101', 'Computer Networks Laboratory': 'CD102' };
const card = (name) => app.getSubjectList().find(s => s.code === CODE[name]);
const tally = (name) => { const a = app.getSubjectAttendance(card(name)); return `${a.attended}/${a.held}`; };
// The toast keeps "(up to 14 Oct)" together with non-breaking spaces.
const plain = (t) => String(t).replace(/\u00a0/g, ' ');
const overall = () => { const o = app.getOverallAttendance(); return `${o.attended}/${o.total}`; };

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
console.log('📅 FIGURES UP TO: ERP SCANS AND PORTAL COUNTS (#536)');
console.log('==================================================================');

check('Mark keys match the timetable (test set-up)', () =>
  app.attendanceKeyFor(CLASSES[0]) === K101 && app.attendanceKeyFor(CLASSES[1]) === K102 ? true : 'keys differ');

check('Defaults: an ERP scan says yesterday, Portal counts say today', () =>
  app.figuresUpToDefault('scan') === '2026-10-13' && app.figuresUpToDefault('portal') === '2026-10-14'
    ? true : `${app.figuresUpToDefault('scan')} / ${app.figuresUpToDefault('portal')}`);

check('Only a real YYYY-MM-DD counts as a date', () =>
  app.isFiguresUpTo('2026-10-13') && !app.isFiguresUpTo('') && !app.isFiguresUpTo('13/10/2026')
    && !app.isFiguresUpTo('2026-13-45') && !app.isFiguresUpTo(null) && !app.isFiguresUpTo(20261013) ? true : 'bad date accepted');

check('0/0 scan up to yesterday + Present today (10 am, scan saved 3 pm) -> 1/1', () => {
  seed({ baselines: { CD101: base('Discrete Mathematics', 'CD101', 0, 0, '2026-10-13') }, marks: { '2026-10-14': { [K101]: 'attended' } } });
  return tally('Discrete Mathematics') === '1/1' ? true : tally('Discrete Mathematics');
});

check('ERP A up to yesterday + both of today\'s classes Present -> CD101 19/25, CD102 8/11, overall 27/36', () => {
  seed({ baselines: erpA('2026-10-13'), marks: todayBoth });
  const got = `${tally('Discrete Mathematics')} ${tally('Computer Networks Laboratory')} ${overall()}`;
  return got === '19/25 8/11 27/36' ? true : got;
});

check('ERP A up to today: today\'s marks are already in the figures -> 18/24, 7/10, 25/34', () => {
  seed({ baselines: erpA('2026-10-14'), marks: todayBoth });
  const got = `${tally('Discrete Mathematics')} ${tally('Computer Networks Laboratory')} ${overall()}`;
  return got === '18/24 7/10 25/34' ? true : got;
});

check('Up to an earlier day (Fri 9 Oct): Monday and today count, Friday is inside', () => {
  seed({
    baselines: { CD101: base('Discrete Mathematics', 'CD101', 18, 6, '2026-10-09') },
    marks: { '2026-10-09': { [K101]: 'attended' }, '2026-10-12': { [K101]: 'skipped' }, '2026-10-14': { [K101]: 'attended' } }
  });
  return tally('Discrete Mathematics') === '19/26' ? true : tally('Discrete Mathematics');
});

check('Portal counts typed at 9 am up to today: classes later that day count on top -> 19/25, 8/11, 27/36', () => {
  seed({ baselines: erpA('2026-10-14', '2026-10-14T03:30:00.000Z'), marks: todayBoth });
  const got = `${tally('Discrete Mathematics')} ${tally('Computer Networks Laboratory')} ${overall()}`;
  return got === '19/25 8/11 27/36' ? true : got;
});

check('Typed at 10:30 am up to today: the 10 am class is inside, the 11 am lab counts on top', () => {
  seed({ baselines: erpA('2026-10-14', '2026-10-14T05:00:00.000Z'), marks: todayBoth });
  const got = `${tally('Discrete Mathematics')} ${tally('Computer Networks Laboratory')} ${overall()}`;
  return got === '18/24 8/11 26/35' ? true : got;
});

check('Up to an earlier day, saved days later: every class on that day is inside, whatever its time', () => {
  seed({ baselines: { CD101: base('Discrete Mathematics', 'CD101', 18, 6, '2026-10-12') }, marks: { '2026-10-12': { [K101]: 'attended' }, '2026-10-14': { [K101]: 'attended' } } });
  return tally('Discrete Mathematics') === '19/25' ? true : tally('Discrete Mathematics');
});

check('Old scan (no date) saved 3 pm: today\'s 10 am class stays inside it, as before', () => {
  seed({ baselines: erpA(null), marks: todayBoth });
  const got = `${tally('Discrete Mathematics')} ${tally('Computer Networks Laboratory')} ${overall()}`;
  return got === '18/24 7/10 25/34' ? true : got;
});

check('Old scan (no date) saved 10:30 am: the 11 am lab counts on top, as before', () => {
  seed({ baselines: erpA(null, '2026-10-14T05:00:00.000Z'), marks: todayBoth });
  const got = `${tally('Discrete Mathematics')} ${tally('Computer Networks Laboratory')}`;
  return got === '18/24 8/11' ? true : got;
});

check('A lab-only subject is saved as a lab; a lecture subject is not', () => {
  seed();
  return app.baselineClassTypeFor('Computer Networks', 'CD102') === 'lab' && app.baselineClassTypeFor('Discrete Mathematics', 'CD101') === null
    ? true : `${app.baselineClassTypeFor('Computer Networks', 'CD102')} / ${app.baselineClassTypeFor('Discrete Mathematics', 'CD101')}`;
});

check('Lab scan saved as the review saves it ("Computer Networks", lab) + a lab mark after it -> 8/11, one subject', () => {
  seed({
    baselines: { CD102: { ...base('Computer Networks', 'CD102', 7, 3, '2026-10-13'), classType: 'lab' } },
    marks: { '2026-10-14': { [K102]: 'attended' } }
  });
  const a = app.getSubjectAttendance(card('Computer Networks Laboratory'));
  return `${a.attended}/${a.held}` === '8/11' && overall() === '8/11' ? true : `${a.attended}/${a.held} overall ${overall()}`;
});

check('Same, up to today: the lab mark is inside the scan and the toast can say so', () => {
  seed({
    baselines: { CD102: { ...base('Computer Networks', 'CD102', 7, 3, '2026-10-14'), classType: 'lab' } },
    marks: { '2026-10-14': { [K102]: 'attended' } }
  });
  const hit = app.marksAlreadyInScan('2026-10-14', [K102]);
  return overall() === '7/10' && hit && hit.covered === 1 ? true : `${overall()} ${JSON.stringify(hit)}`;
});

check('A phone that kept the old numbers before #558 follows the same date rule', () => {
  seed({ baselines: erpA('2026-10-14'), marks: todayBoth, mode: 'v1' });
  const got = `${tally('Discrete Mathematics')} ${tally('Computer Networks Laboratory')}`;
  return got === '18/24 7/10' ? true : got;
});

check('Toast: marks inside the figures are named, with the day', () => {
  seed({ baselines: erpA('2026-10-14'), marks: todayBoth });
  const hit = app.marksAlreadyInScan('2026-10-14', [K101, K102]);
  return hit && hit.covered === 2 && plain(app.alreadyInScanText(hit)) === 'Already in your ERP figures (up to 14 Oct)'
    && plain(app.alreadyInScanText({ covered: 1, upTo: '2026-10-14' }, 2)) === '1 already in your ERP figures (up to 14 Oct)'
    ? true : JSON.stringify(hit);
});

check('Toast: nothing to say when the marks count on top', () => {
  seed({ baselines: erpA('2026-10-13'), marks: todayBoth });
  return app.marksAlreadyInScan('2026-10-14', [K101, K102]) === null ? true : 'said covered';
});

check('Toast: an old scan that covers a mark says so without a day', () => {
  seed({ baselines: erpA(null), marks: todayBoth });
  const hit = app.marksAlreadyInScan('2026-10-14', [K101]);
  return hit && app.alreadyInScanText(hit) === 'Already in your ERP figures' ? true : JSON.stringify(hit);
});

check('Toast: says it on a phone that kept the old numbers before #558 too', () => {
  seed({ baselines: erpA('2026-10-14'), marks: todayBoth, mode: 'v1' });
  const hit = app.marksAlreadyInScan('2026-10-14', [K101]);
  return hit && hit.covered === 1 ? true : JSON.stringify(hit);
});

check('Backup and the cloud copy keep the date; restoring them gives the same numbers', () => {
  seed({ baselines: erpA('2026-10-13'), marks: todayBoth });
  const backup = JSON.parse(JSON.stringify(app.deskBackupSnapshot()));
  const cloud = JSON.parse(JSON.stringify(app.deskCloudCopy()));
  if (backup.attendanceBaseline.CD101.figuresUpTo !== '2026-10-13') return 'backup dropped it';
  if (cloud.attendanceBaseline.CD101.figuresUpTo !== '2026-10-13') return 'cloud copy dropped it';
  const row = app.DESK_DATASETS.find(d => d.key === app.KEY_ATTENDANCE_BASELINE);
  seed({ marks: todayBoth });
  row.restore(backup.attendanceBaseline);
  const fromBackup = overall();
  seed({ marks: todayBoth });
  row.apply(cloud.attendanceBaseline);
  const fromCloud = overall();
  return fromBackup === '27/36' && fromCloud === '27/36' ? true : `${fromBackup} / ${fromCloud}`;
});

check('An old backup (no date) still restores, with the old numbers', () => {
  const row = app.DESK_DATASETS.find(d => d.key === app.KEY_ATTENDANCE_BASELINE);
  seed({ marks: todayBoth });
  row.restore(erpA(null));
  return overall() === '25/34' ? true : overall();
});

check('Rescan cleanup keeps the date (the later one when two merge)', () => {
  seed();
  const plan = app.generateDeclutterPlan(TT, {
    CD101: base('Discrete Mathematics', 'CD101', 10, 2, '2026-10-09'),
    'Discrete Maths': base('Discrete Mathematics', '', 3, 1, '2026-10-12'),
    CD102: base('Computer Networks Laboratory', 'CD102', 7, 3, null)
  }, []);
  const nb = plan.newBaselines;
  return nb.CD101 && nb.CD101.figuresUpTo === '2026-10-12' && nb.CD102 && !('figuresUpTo' in nb.CD102)
    ? true : JSON.stringify(nb);
});

console.log('\n========================================');
console.log(`TOTAL SCENARIOS CHECKED: ${total}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${total - passed}`);
console.log('========================================');
if (errors.length) process.exit(1);
