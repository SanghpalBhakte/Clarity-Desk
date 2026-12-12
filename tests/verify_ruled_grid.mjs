// ==================================================================
// Clarity Desk: the ruled-table timetable reader (Read on this phone)
// ==================================================================
// Line finding, cell text and column spans on made-up data. The reader on
// real pixels is scored by `npm run test:ocr-kit`.
import fs from 'fs';
import path from 'path';
import assert from 'assert';
import { fileURLToPath } from 'url';
import { withTimetableOcr } from './lazy-modules.mjs';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const stub = () => ({ style: {}, classList: { add() {}, remove() {} }, addEventListener() {}, appendChild() {}, querySelector: () => null, querySelectorAll: () => [] });
globalThis.window = globalThis;
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, clear() {} };
// 'loading' keeps app.js from starting: only its functions are needed here.
globalThis.document = { ...stub(), readyState: 'loading', getElementById: stub, createElement: stub, body: stub(), documentElement: stub(), head: stub() };
globalThis.requestAnimationFrame = () => 0;
if (!globalThis.addEventListener) globalThis.addEventListener = () => {};
const app = fs.readFileSync(`${ROOT}/app.js`, 'utf8').replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g,
  'const STUDENT = {}, TIMETABLE = {}, EMPTY_TIMETABLE = {}, ASSIGNMENTS = [], NOTICES = [], QUICK_LINKS = [];');
const api = new Function(`${withTimetableOcr(app)}\nreturn { findRuledCells, parseRuledCellText, readRuledLegends, layoutRuledTimetable, expandGridCellsToScheduleRows, fitAiCellsToRuledGrid };`)();

let passed = 0;
const test = (name, fn) => { fn(); passed++; console.log(`✓ ${name}`); };

test('the printed lines give the AI\'s cut-short cells their full length (boxes found on a real tilted phone photo)', () => {
  const boxes = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/sample-07-ruled-boxes.json`, 'utf8'));
  const periods = [1, 2, 3, 4, 5, 6, 7].map(n => ({ n }));
  const E = code => ({ code }), L = (code, batch) => ({ code, batch, type: 'lab' });
  // What the AI returned for this photo: long cells cut to the column under
  // their text, and Wednesday's lab block split into two one-hour cells.
  const ai = [
    { day: 'Mon', periods: [2], entries: [E('AI')] }, { day: 'Mon', periods: [6], entries: [E('MDM')] },
    { day: 'Tue', periods: [3, 4], entries: [E('APP')] }, { day: 'Tue', periods: [7], entries: [E('OE-3')] },
    { day: 'Wed', periods: [1], entries: [L('OOP', 'B2'), L('BDAV', 'A2')] }, { day: 'Wed', periods: [2], entries: [L('APP', 'C2')] },
    { day: 'Wed', periods: [5], entries: [E('OOP')] },
    { day: 'Thu', periods: [6], entries: [E('ES')] },
    { day: 'Sat', periods: [2], entries: [E('AEC')] },
  ];
  const got = api.fitAiCellsToRuledGrid(periods, ai, boxes)
    .map(c => `${c.day} ${c.periods.join(',')} ${c.entries.map(e => e.code + (e.batch ? '-' + e.batch : '')).join(' ')}`);
  assert.deepStrictEqual(got, [
    'Mon 2 AI', 'Mon 5,6,7 MDM', 'Tue 3,4 APP', 'Tue 5,6,7 OE-3',
    'Wed 1,2 OOP-B2 BDAV-A2 APP-C2', 'Wed 5 OOP', 'Thu 6 ES', 'Sat 1,2 AEC',
  ]);
});

test('the line check leaves the AI\'s reading alone when the lines don\'t match it', () => {
  const boxes = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/sample-07-ruled-boxes.json`, 'utf8'));
  const ai = [{ day: 'Mon', periods: [6], entries: [{ code: 'MDM' }] }];
  // A header with a different number of class columns than the photo has.
  assert.deepStrictEqual(api.fitAiCellsToRuledGrid([1, 2, 3].map(n => ({ n })), ai, boxes), ai);
  assert.deepStrictEqual(api.fitAiCellsToRuledGrid([1, 2, 3, 4, 5, 6, 7].map(n => ({ n })), ai, []), ai);
});

test('a merged cell comes out as one wide box, and empty cells have no ink', () => {
  const W = 600, H = 400;
  const gray = new Uint8Array(W * H).fill(230);
  const bar = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) gray[y * W + x] = 20; };
  [50, 150, 250, 350].forEach(y => bar(50, y, 550, y + 1));
  [50, 250, 550].forEach(x => bar(x, 50, x + 1, 351));
  bar(400, 50, 401, 150);   // only the top row is split in two on the right
  bar(120, 90, 140, 105);   // writing in the top left cell
  const cells = api.findRuledCells(gray, W, H);
  assert.strictEqual(cells.length, 7);
  assert.strictEqual(cells.filter(c => c.hasInk).length, 1);
  assert.strictEqual(cells.filter(c => c.x1 - c.x0 > 280).length, 2, 'the two unsplit right-hand cells');
});

test('one entry per lab group, with or without the branch in the middle', () => {
  assert.deepStrictEqual(api.parseRuledCellText('QA - A2 (ABC) WEB - B2 (DEF)\nDB - C2 (GHI)').map(e => [e.subject, e.batch, e.teacher]),
    [['QA', 'A2', 'ABC'], ['WEB', 'B2', 'DEF'], ['DB', 'C2', 'GHI']]);
  assert.deepStrictEqual(api.parseRuledCellText('DS-AI-B2 (ABC)').map(e => [e.subject, e.batch]), [['DS', 'B2']]);
});

test('a group the pattern could not read marks the rest for checking', () => {
  assert.ok(api.parseRuledCellText('QA - A2 (ABC) WEB B2 DEF').every(e => e.guessed));
});

test('subject and teacher initials, stray marks and breaks', () => {
  assert.deepStrictEqual(api.parseRuledCellText('Al\nViL'), [{ subject: 'AI', batch: '', teacher: 'VIL' }]);
  assert.deepStrictEqual(api.parseRuledCellText('WEB LECT. ABC |'), [{ subject: 'WEB', batch: '', teacher: 'ABC' }]);
  assert.deepStrictEqual(api.parseRuledCellText('OE - 3'), [{ subject: 'OE-3', batch: '', teacher: '' }]);
  assert.deepStrictEqual(api.parseRuledCellText('Recess'), []);
  assert.strictEqual(api.parseRuledCellText('Open Elective 1')[0].subject, 'Open Elective 1');
  assert.deepStrictEqual(api.parseRuledCellText('OE 3 ABC'), [{ subject: 'OE 3', batch: '', teacher: 'ABC' }]);
});

test('legends come from neighbouring cells', () => {
  const cell = (x0, x1, y, text) => ({ x0, x1, y0: y, y1: y + 20, text });
  // Two classes side by side inside the grid are not a legend row.
  const grid = [cell(0, 90, 0, 'MONDAY'), cell(100, 300, 0, 'Applied Mathematics'), cell(302, 380, 0, 'QA')];
  assert.deepStrictEqual(api.readRuledLegends(grid), { subjects: {}, faculty: {} });
  assert.deepStrictEqual(api.readRuledLegends([
    cell(0, 90, -40, 'MONDAY'),
    cell(0, 300, 0, 'Database Design Basics'), cell(302, 380, 0, 'DDB'),
    cell(0, 60, 30, 'ABC'), cell(62, 300, 30, 'Prof. A. B. Sample')
  ]), { subjects: { DDB: 'Database Design Basics' }, faculty: { ABC: 'Prof. A. B. Sample' } });
});

test('a cell covers every period column inside it; recess columns have none', () => {
  const box = (x0, x1, y0, y1, text) => ({ x0, x1, y0, y1, text, confidence: 90 });
  const col = [[100, 200], [200, 300], [300, 360], [360, 460]];
  const cells = [
    box(100, 200, 0, 20, '9:00 AM'), box(200, 300, 0, 20, '10:00 AM'), box(360, 460, 0, 20, '11:15 AM'),
    box(100, 200, 20, 40, '10:00 AM'), box(200, 300, 20, 40, '11:00 AM'), box(360, 460, 20, 40, '12:15 PM'),
    box(300, 360, 0, 40, 'Recess'),
    ...['MONDAY', 'TUESDAY', 'WEDNESDAY'].map((d, i) => box(0, 100, 50 + i * 50, 100 + i * 50, d)),
    box(col[0][0], col[1][1], 50, 100, 'WEB - A2 (ABC)'),
    box(col[3][0], col[3][1], 100, 150, 'MATH\nDEF'),
    box(col[2][0], col[2][1], 150, 200, 'Recess')
  ];
  const layout = api.layoutRuledTimetable(cells);
  assert.strictEqual(layout.periods.length, 3);
  assert.deepStrictEqual(layout.schedule.map(c => [c.day, c.periods]), [['Mon', [1, 2]], ['Tue', [3]]]);
  layout.schedule.forEach(c => c.entries.forEach(e => { e.batches = e.batch ? [e.batch] : []; e.batch = ''; }));
  const rows = api.expandGridCellsToScheduleRows(layout.periods, layout.schedule);
  assert.deepStrictEqual(rows.map(r => [r.day, r.time, r.end, r.subject, r.batches || []]),
    [['Mon', '09:00', '11:00', 'WEB', ['A2']], ['Tue', '11:15', '12:15', 'MATH', []]]);
});

test('no day column means no layout', () => {
  assert.strictEqual(api.layoutRuledTimetable([{ x0: 0, x1: 100, y0: 0, y1: 20, text: 'Notes' }]), null);
});

console.log(`\n${passed} passed`);
process.exit(0);
