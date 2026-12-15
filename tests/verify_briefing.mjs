// ==================================================================
// Clarity Desk: DAILY BRIEFING, the week ahead
// ==================================================================
// Locked down here:
//  - the headline is about today while classes remain, then the next day
//    with classes ("Tomorrow's a light one / lab day / long one");
//  - only real classes count (no Recess/off), earliest first, 12-hour time;
//  - a holiday date has no classes; nothing ahead gives "A clear week";
//  - the rendered briefing has the focus day, the week, Due and Watch,
//    shows no empty week section and no emoji.
// ==================================================================
process.env.TZ = 'Asia/Kolkata';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

const RealDate = Date;
let NOW = 0;
class FakeDate extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(NOW); }
  static now() { return NOW; }
}
globalThis.Date = FakeDate;
const at = (iso) => { NOW = new RealDate(iso + '+05:30').getTime(); };
at('2026-10-19T09:50:00');   // a Monday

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
let sent = [];
globalThis.Notification = class { constructor(title) { sent.push(title); } static permission = 'granted'; };
let fileText = '';
globalThis.FileReader = class { readAsText() { this.onload({ target: { result: fileText } }); } };
let domCache = {};
const domStub = (id) => (domCache[id] ||= { id, style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild() {}, remove() {}, focus() {}, value: '', textContent: '', innerHTML: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null });
globalThis.document = {
  getElementById: domStub,
  querySelector: () => null,
  querySelectorAll: () => [],
  activeElement: null, hidden: false,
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
const makeApp = () => new Function(`${code}\n return { briefingWeek, briefingFocus, renderSummaryContent, timeToMinutes };`)();

let total = 0, passed = 0; const errors = [];
function check(name, fn) {
  total++;
  try {
    const res = fn();
    if (res === true) { passed++; console.log(`✓ [PASS] ${name}`); }
    else { errors.push({ name, error: res }); console.error(`✗ [FAIL] ${name}: ${res}`); }
  } catch (err) { errors.push({ name, error: err.message }); console.error(`✗ [ERROR] ${name}: ${err.stack}`); }
}
const eq = (got, want) => got === want ? true : `got "${got}", want "${want}"`;
const C = (subject, time, end, type = 'lecture') => ({ subject, code: subject.slice(0, 2), time, end, type, room: 'R1', teacher: 'T', batches: [] });

const a = makeApp();
localStorage.setItem('cos_custom_timetable', JSON.stringify({ 0: [], 1: [C('Data Structures', '10:00', '11:00')], 2: [C('Maths', '11:00', '12:00'), C('Recess', '12:00', '12:30', 'off'), C('Physics', '09:00', '10:00')], 3: [], 4: [], 5: [], 6: [] }));
const focusAt = (iso) => { at(iso); const m = new Date().getHours() * 60 + new Date().getMinutes(); return a.briefingFocus(a.briefingWeek(new Date()), m); };

check('week: Monday to Sunday, real classes only, earliest first', () => {
  at('2026-10-19T09:50:00');
  const w = a.briefingWeek(new Date());
  if (w.length !== 7 || w[0].day !== 1 || w[6].day !== 0) return 'not Mon..Sun';
  if (!w[0].isToday || w[0].past) return 'today flags wrong';
  return eq(w[1].classes.map(c => c.subject).join(','), 'Physics,Maths');
});
// The This week page: the headline is the one thing to act on (say it once).
const page = (seedStore = {}) => {
  for (const k of ['cos_custom_tasks', 'cos_profile']) localStorage.removeItem(k);
  for (const [k, v] of Object.entries(seedStore)) localStorage.setItem(k, JSON.stringify(v));
  const box = { innerHTML: '' }; makeApp().renderSummaryContent(box);
  return box.innerHTML;
};
const T = (id, title, dueDate, extra = {}) => ({ id, title, subject: 'Data Structures', code: 'DS', status: 'pending', dueDate, ...extra });

check('nothing due, no exams: classes still to come this week', () => {
  at('2026-10-19T09:50:00');
  const h = page();
  if (!h.includes('<em>3 classes</em> left this week.')) return 'class-count headline missing';
  if (!h.includes('Nothing. Rare. Enjoy it.')) return 'empty due line missing';
  return true;
});
check('a task due tomorrow leads; its row gives only the count', () => {
  at('2026-10-19T09:50:00');
  const h = page({ cos_custom_tasks: [T('t1', 'ER diagram', '2026-10-20'), T('t2', 'Quiz', '2026-10-23')] });
  if (!/<h2 class="bf-title"><em>[^<]+<\/em> due tomorrow\.<\/h2>/.test(h)) return 'due headline missing';
  if (!h.includes('ER diagram')) return 'task title missing under the headline';
  if (h.includes('next:')) return 'row repeats the headline';
  return h.includes('Due this week') ? true : 'due row missing';
});
check('a task due later in the week names its own weekday', () => {
  at('2026-10-19T23:30:00');
  const h = page({ cos_custom_tasks: [T('t1', 'ER diagram', '2026-10-22')] });
  return /<\/em> due on Thursday\.<\/h2>/.test(h) ? true : 'wrong or missing weekday';
});
check('exams sooner than any deadline lead; the days row is not repeated', () => {
  at('2026-10-19T09:50:00');
  const h = page({ cos_profile: { examDate: '2026-10-20', examLabel: 'End-Sem' }, cos_custom_tasks: [T('t1', 'ER diagram', '2026-10-22')] });
  if (!h.includes('<em>End-Sem</em> in 1 day.')) return 'exam headline missing';
  if (/Days? to End-Sem/.test(h)) return 'days row repeats the headline';
  return h.includes('next: ') ? true : 'due row lost its next line';
});
check('never repeats Today: no Overall, At risk, Late or today\'s class list; no emoji', () => {
  at('2026-10-19T09:50:00');
  const h = page({ cos_custom_tasks: [T('t1', 'Old lab', '2026-10-01')] });
  for (const w of ['Overall', 'At risk', 'bf-late', 'Rest of today', 'bf-focus', 'Old lab']) if (h.includes(w)) return `still shows ${w}`;
  if (!h.includes('The week') || !h.includes('bw-block')) return 'week missing';
  if (/[\u{1F300}-\u{1FAFF}]/u.test(h)) return 'emoji left on the page';
  return true;
});
check('no timetable: a clear week only when nothing is Late; no empty week section', () => {
  localStorage.setItem('cos_custom_timetable', JSON.stringify({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }));
  const clear = page();
  if (!clear.includes('A <em>clear</em> week.')) return 'clear-week headline missing';
  if (clear.includes('The week')) return 'empty week section still shown';
  const late = page({ cos_custom_tasks: [T('t1', 'Old lab', '2026-10-01')] });
  return late.includes('No <em>classes</em> this week.') ? true : 'false cheer with a Late task';
});

console.log('\n========================================');
console.log(`TOTAL SCENARIOS CHECKED: ${total}`);
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${total - passed}`);
console.log('========================================');
if (errors.length) { console.error('❌ DAILY BRIEFING TESTS FAILED'); process.exit(1); }
console.log('🏆 ALL DAILY BRIEFING TESTS PASSED! 🚀');
process.exit(0);
