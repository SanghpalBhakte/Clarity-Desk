// ==================================================================
// Clarity Desk: saying what a timetable photo could not give
// ==================================================================
// Read on this phone: why a poor read came out poor (phoneReadProblem), and
// the week the review draws (weekShape). All text is made
// up; the real pictures are checked by `npm run test:ocr-kit`.
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';
import { withTimetableOcr } from './lazy-modules.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const stub = () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [] });
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {} };
globalThis.document = { ...stub(), readyState: 'loading', getElementById: stub, createElement: stub, body: stub(), documentElement: stub(), head: stub() };
globalThis.requestAnimationFrame = () => 0;
if (!globalThis.addEventListener) globalThis.addEventListener = () => {};
const app = fs.readFileSync(`${ROOT}/app.js`, 'utf8').replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g,
  'const STUDENT = {}, TIMETABLE = {}, EMPTY_TIMETABLE = {}, ASSIGNMENTS = [], NOTICES = [], QUICK_LINKS = [];');
const api = new Function(`${withTimetableOcr(app)}\nreturn TimetableOcr;`)();

let passed = 0, failed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log(`✓ ${name}`); } catch (e) { failed++; console.error(`✗ ${name}\n  ${e.message.split('\n').slice(0, 12).join('\n  ')}`); }
};

// ── Why a read came out poor ──────────────────────────────────
// A table as the lines reader sees it: rows of boxes, 100 px wide and 40 tall.
const boxes = (grid, confidence = 90) => grid.flatMap((row, r) => row.map((text, c) => (
  { x0: c * 100, x1: c * 100 + 98, y0: r * 40, y1: r * 40 + 38, text, confidence: text ? confidence : 0, hasInk: true })));
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const WEEK = [['DAY', '10:00 - 11:00', '11:00 - 12:00', '12:00 - 1:00'],
  ...DAYS.map((d, i) => [d, ['DSA', 'Maths', 'Optics'][i % 3], ['Maths', 'DSA'][i % 2], 'Recess'])];
const problem = (grid, confidence) => api.phoneReadProblem(boxes(grid, confidence));

test('a table read with little doubt has no problem', () => {
  assert.strictEqual(problem(WEEK), '');
  assert.strictEqual(problem(WEEK, 76), '');
});
test('a table the reader was mostly unsure of is unreadable', () => {
  assert.strictEqual(problem(WEEK, 31), 'unreadable');
  assert.strictEqual(problem(WEEK, 53), 'unreadable');
});
test('boxes with writing that gave no text count as not read', () => {
  assert.strictEqual(problem(WEEK.map(row => row.map((t, c) => (c < 1 ? t : '')))), 'unreadable');
});
test('days across the top are a layout the phone cannot read, sharp or soft', () => {
  const turned = [['TIME', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY'], ['10-11', 'DSA', 'Maths', 'DSA', 'Optics'], ['11-12', 'Maths', 'DSA', 'Optics', 'DSA'], ['12-1', 'Optics', 'Maths', 'Maths', 'DSA']];
  assert.strictEqual(problem(turned), 'across');
  assert.strictEqual(problem(turned, 40), 'across');
});
test('two day names side by side are not days across the top', () => {
  assert.strictEqual(problem([...WEEK, ['Extra class on', 'Monday', 'Tuesday', 'DSA']]), '');
});
test('the same departments under every day are several classes on one sheet', () => {
  const shared = [['CLASS', '10:00 - 11:00', '11:00 - 12:00'], ...['', '', ''].flatMap(() => ['CIVIL', 'MECH.', 'CSE'].map(d => [d, 'Maths', 'Physics']))];
  assert.strictEqual(problem(shared), 'shared');
  // A full week with the day names readable, and one department misread once.
  const week = [['DAY', 'CLASS', '10:00 - 11:00'], ...DAYS.slice(0, 5).flatMap((d, i) => ['CIVIL', 'MECH.', 'CSE'].map(n => [d, i === 2 && n === 'CIVIL' ? 'ClVlL' : n, 'Maths']))];
  assert.strictEqual(problem(week), 'shared');
});
test('two class tables on one page are several classes on one sheet', () => {
  const other = [WEEK[0], ...DAYS.map((d, i) => [d, `Subject ${'PQRSTU'[i]}`, `Topic ${'PQRSTU'[i]}`, 'Library'])];
  assert.strictEqual(problem([...WEEK, ...other]), 'shared');
});
test('a day name printed beside every line of its day is one class', () => {
  assert.strictEqual(problem([WEEK[0], ...DAYS.flatMap(d => [[d, 'DSA', 'Maths', 'Optics'], [d, 'Maths', 'DSA', 'Optics']])]), '');
});
test('lab groups or breaks repeated under every day are still one class', () => {
  for (const names of [['A1', 'A2', 'A3'], ['Batch A1', 'Batch A2', 'Batch A3']]) {
    assert.strictEqual(problem([['DAY', 'GROUP', '10:00 - 11:00'], ...DAYS.slice(0, 4).flatMap(d => names.map(g => [d, g, 'DSA Lab']))]), '');
  }
  const breaks = [['DAY', 'x', 'y'], ...DAYS.slice(0, 4).flatMap(d => ['Recess', 'Lunch', 'Break'].map(b => [d, b, 'DSA']))];
  assert.strictEqual(problem(breaks), '');
});
test('labs that rotate between groups, or a Type column under the table, are one class', () => {
  const labs = ['DSA Lab', 'OS Lab', 'CN Lab'];
  assert.strictEqual(problem([['DAY', '10:00 - 12:00', 'x'], ...DAYS.slice(0, 4).flatMap((d, i) => [0, 1, 2].map(g => [d, labs[(g + i) % 3], 'Maths']))]), '');
  const kinds = [...Array(4).fill('Theory'), ...Array(3).fill('Practical'), ...Array(3).fill('Tutorial')];
  assert.strictEqual(problem([...WEEK, ...kinds.map((k, i) => [`Subject ${i}`, k, 'AB', 'x'])]), '');
});
test('a week with the same subjects again and again is one class', () => {
  assert.strictEqual(problem([WEEK[0], ...DAYS.map((d, i) => [d, i < 3 ? 'DSA' : 'Maths', i < 3 ? 'Maths' : 'DSA', 'Optics'])]), '');
});
test('no table lines found: nothing is claimed', () => {
  assert.strictEqual(api.phoneReadProblem([]), '');
  assert.strictEqual(api.phoneReadProblem(undefined), '');
});

// ── The piece of the photo each class was read from ───────────
// Written text sits 10 px inside its box, 30 wide and 20 tall.
const inked = (grid) => boxes(grid).map(b => ({ ...b, ink: { x0: b.x0 + 10, y0: b.y0 + 10, x1: b.x0 + 40, y1: b.y0 + 30 } }));
const NAMES = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'];
const sheet = (monday) => [['DAY', '9:00 AM\n10:00 AM', '10:00 AM\n11:00 AM', '11:15 AM\n12:15 PM'],
  ...NAMES.map((d, i) => [d, ...(i ? ['Chemistry\nW101', 'Optics\nW102', 'Algebra\nW103'] : monday)])];
const readRows = (monday) => api.rowsFromRuledCells(inked(sheet(monday)), [], {}, {}).filter(r => r.day === 'Mon');

test('a class knows where on the photo it was read', () => {
  const rows = readRows(['Ceramics\nW101', 'Optics\nW102', 'Algebra\nW103']);
  assert.deepStrictEqual(rows.find(r => r.subject === 'Optics').photo, { x0: 210, y0: 50, x1: 240, y1: 70 });
});
test('two hours joined into one class keep both pieces', () => {
  const [lab] = readRows(['Optics Lab\nW101', 'Optics Lab\nW101', 'Algebra\nW103']);
  assert.deepStrictEqual([lab.time, lab.end, lab.photo], ['09:00', '11:00', { x0: 110, y0: 50, x1: 240, y1: 70 }]);
});
test('a break worked out from the times has no piece', () => {
  const rows = readRows(['Ceramics\nW101', 'Optics\nW102', 'Algebra\nW103']);
  assert.deepStrictEqual(rows.filter(r => r.type === 'off').map(r => 'photo' in r), [false]);
});
test('a joined class with only one known place keeps that one', () => {
  const half = (time, end, photo) => ({ day: 'Mon', time, end, subject: 'Optics', type: 'lecture', ...(photo ? { photo } : {}) });
  const spot = { x0: 1, y0: 2, x1: 3, y1: 4 };
  assert.deepStrictEqual(api.mergeAdjacentDuplicatePeriods([half('09:00', '10:00', spot), half('10:00', '11:00')])[0].photo, spot);
  assert.deepStrictEqual(api.mergeAdjacentDuplicatePeriods([half('09:00', '10:00'), half('10:00', '11:00', spot)])[0].photo, spot);
  assert.ok(!('photo' in api.mergeAdjacentDuplicatePeriods([half('09:00', '10:00'), half('10:00', '11:00')])[0]));
});
test('a photo that cannot be read shows the part that says why', () => {
  const turned = inked([['', '', '', '', ''], ['TIME', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY'], ['10-11', 'DSA', 'Maths', 'DSA', 'Optics']]);
  const top = api.problemSpot('across', turned);
  assert.ok(top.x0 <= 100 && top.y0 <= 40 && top.y0 > 20, JSON.stringify(top));       // the row of day names, not the title above it
  const middle = api.problemSpot('unreadable', inked(WEEK));
  assert.ok(middle.x0 < 200 && middle.x1 > 200 && middle.y0 < 140 && middle.y1 > 140, JSON.stringify(middle));
  for (const spot of [top, middle, api.problemSpot('shared', inked(WEEK))]) assert.ok(Math.abs((spot.x1 - spot.x0) / (spot.y1 - spot.y0) - 3.2) < 0.01);
});

// ── The week the review draws ─────────────────────────────────
const row = (day, time, end, more = {}) => ({ day, time, end, type: 'lecture', subject: 'Data Structures', code: 'DS', ...more });
const FULL = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].flatMap(d => [row(d, '14:00', '17:00'), row(d, '10:15', '11:15')]);
const off = (day, time, end) => row(day, time, end, { type: 'off', subject: 'Recess', code: '' });
const days = (rows, check) => api.weekShape(rows, check).days;
const day = (rows, name, check) => days(rows, check).find(d => d.day === name);
const marks = (rows) => api.weekShape(rows).marks.map(m => m.label);

test('Monday to Friday always show, and a weekend day only when it has a class', () => {
  assert.deepStrictEqual(days(FULL).map(d => d.day), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  assert.deepStrictEqual(days([...FULL, row('Sat', '09:00', '11:00')]).map(d => d.day), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
});
test('a weekday with no class says so, also when it only has a break', () => {
  const noThu = FULL.filter(r => r.day !== 'Thu');
  assert.deepStrictEqual(days(noThu).filter(d => d.none).map(d => d.day), ['Thu']);
  assert.deepStrictEqual(days([...noThu, off('Thu', '12:00', '13:00')]).filter(d => d.none).map(d => d.day), ['Thu']);
  assert.deepStrictEqual(days(FULL).filter(d => d.none), []);
});
test('classes sit at their own time, earliest first', () => {
  const shape = api.weekShape(FULL);
  assert.strictEqual(shape.hours, 6.75);
  assert.deepStrictEqual(shape.days[0].blocks.map(b => [b.from, b.to]), [[0, 1], [3.75, 6.75]]);
});
test('the side shows when the day starts, starts again after a shared gap, and ends', () => {
  const week = ['Mon', 'Tue'].flatMap(d => [row(d, '10:00', '12:00'), row(d, '12:45', '14:45'), row(d, '15:00', '18:00')]);
  assert.deepStrictEqual(marks(week), ['10 AM', '12:45', '3 PM', '6 PM']);
});
test('a long stretch with no shared gap still gets a time in it, and times never touch', () => {
  assert.deepStrictEqual(marks([9, 10, 11, 12, 13, 14, 15, 16].map(h => row('Mon', `${h}:00`.padStart(5, '0'), `${h + 1}:00`))), ['9 AM', '11 AM', '1 PM', '3 PM', '5 PM']);
  const close = api.weekShape([row('Mon', '09:00', '09:50'), row('Mon', '10:00', '10:50'), row('Mon', '11:00', '17:00')]);
  close.marks.forEach((m, i) => assert.ok(!i || m.at - close.marks[i - 1].at >= 0.6, JSON.stringify(close.marks)));
});
test('labs at the same time are one block that says how many', () => {
  const labs = ['A1', 'A2', 'A3'].map((g, i) => row('Mon', '10:00', '12:00', { type: 'lab', subject: `Lab ${i}`, code: `L${i}`, batches: [g] }));
  const [block, ...rest] = day([...labs, ...FULL.filter(r => r.day !== 'Mon')], 'Mon').blocks;
  assert.deepStrictEqual([rest.length, block.names[0], block.rows.length], [0, '3 labs', 3]);
});
test('one lab for two groups is that lab, and two classes at once name the first', () => {
  const same = ['A1', 'A2'].map(g => row('Mon', '10:00', '12:00', { type: 'lab', batches: [g] }));
  assert.deepStrictEqual([day(same, 'Mon').blocks[0].names[0], day(same, 'Mon').blocks[0].sub], ['DS', 'Lab']);
  assert.strictEqual(day([row('Mon', '10:00', '11:00'), row('Mon', '10:00', '11:00', { subject: 'Networks', code: 'CN' })], 'Mon').blocks[0].names[0], 'DS +1');
});
test('a block asks for a check when any class in it does', () => {
  const a = row('Mon', '10:00', '12:00'), b = row('Mon', '11:00', '12:00', { subject: 'Networks', code: 'CN' });
  assert.deepStrictEqual(day([a, b, ...FULL], 'Mon', r => r === b).blocks.map(x => x.ask), [true, false]);
});
test('breaks stay out of the picture unless they need a check', () => {
  const lunch = off('Mon', '11:15', '12:00');
  assert.strictEqual(day([...FULL, lunch], 'Mon').blocks.length, 2);
  assert.deepStrictEqual(day([...FULL, lunch], 'Mon', r => r === lunch).blocks.map(b => b.names[0]), ['DS', 'Break', 'DS']);
});
test('a break inside a class is not drawn over it: that class asks instead', () => {
  const inside = { ...FULL[0], subject: 'Recess', code: '', type: 'off', time: '10:15', end: '10:30' };
  const mon = day([...FULL, inside], FULL[0].day, r => r === inside);
  const holds = mon.blocks.filter(b => b.asks.includes(inside));
  assert.strictEqual(mon.blocks.some(b => b.names[0] === 'Break'), false);
  assert.deepStrictEqual(holds.map(b => [b.rows.includes(inside), b.ask]), [[false, true]]);
});

test('a break too short for its name is asked about but not drawn as a sliver', () => {
  const tea = { ...FULL[0], subject: 'Tea', code: '', type: 'off', time: '07:00', end: '07:15' };
  const asked = r => r === tea;
  assert.deepStrictEqual(api.weekShape([...FULL, tea], asked), api.weekShape(FULL, asked));
});
// ── The piece of the photo ──
// A strip of `w` by 20 light pixels with dark ones where `spots` say: [x0, x1, y0, y1].
const strip = (w, ...spots) => {
  const gray = new Uint8ClampedArray(w * 20).fill(210);
  spots.forEach(([x0, x1, y0 = 4, y1 = 16]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x += 2) gray[y * w + x] = 40; });
  return api.writingIn(gray, w, 20);
};
test('a word at one end of a wide cell is shown close up, without the table line at the other end', () => {
  assert.deepStrictEqual(strip(240, [4, 50], [237, 240, 0, 20]), { x0: 4, x1: 49, y0: 4, y1: 16 });
});
test('two groups of words side by side both stay', () => {
  assert.deepStrictEqual(strip(240, [4, 60], [150, 220]), { x0: 4, x1: 219, y0: 4, y1: 16 });
});
test('a speck above the words does not push them to the bottom of the piece', () => {
  assert.deepStrictEqual(strip(100, [10, 60, 10, 18], [30, 34, 0, 2]), { x0: 10, x1: 59, y0: 10, y1: 18 });
});
test('a blank or evenly dark piece is shown whole', () => {
  assert.deepStrictEqual(strip(240), { x0: 0, x1: 240, y0: 0, y1: 20 });
  assert.deepStrictEqual(api.writingIn(new Uint8ClampedArray(240 * 20).fill(60), 240, 20), { x0: 0, x1: 240, y0: 0, y1: 20 });
});
test('a class with an unreadable or backwards time is left out, and its day is not called empty', () => {
  for (const bad of [row('Wed', 'x', 'y'), row('Wed', '15:00', '14:00'), row('Wed', '', '')]) {
    const wed = day([...FULL.filter(r => r.day !== 'Wed'), bad], 'Wed');
    assert.deepStrictEqual([wed.none, wed.blocks.length], [false, 0]);
  }
});
test('a week with nothing to draw draws nothing', () => {
  assert.strictEqual(api.weekShape([]), null);
  assert.strictEqual(api.weekShape([row('Mon', 'x', 'y')]), null);
});
test('a name too wide for its column has shorter ones to try, never a cut one', () => {
  const names = (more) => day([row('Mon', '10:00', '11:00', { code: '', ...more })], 'Mon').blocks[0].names;
  assert.deepStrictEqual(names({ subject: 'Chemistry' }), ['Chemistry', 'Chem', 'Che']);
  assert.deepStrictEqual(names({ subject: 'Library Work', code: 'LIB WORK' }), ['LIB WORK', 'LW', 'LIB']);
  assert.strictEqual(names({ subject: '' })[0], '?');
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
