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
const api = new Function(`${withTimetableOcr(app)}\nreturn { findRuledCells, parseRuledCellText, readRuledLegends, layoutRuledTimetable, expandGridCellsToScheduleRows, fitAiCellsToRuledGrid, estimateRuledSkew, readMissedCells, AIService };`)();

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

test('written boxes the AI skipped are reported, and none when it read everything', () => {
  const boxes = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/sample-07-ruled-boxes.json`, 'utf8'));
  const periods = [1, 2, 3, 4, 5, 6, 7].map(n => ({ n }));
  const expected = JSON.parse(fs.readFileSync(`${ROOT}/timetable-test-kit/expected-output/sample-07.json`, 'utf8'));
  const DN = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat' };
  const truth = Object.entries(expected.grid).flatMap(([d, slots]) => slots.map(sl => ({
    day: DN[d], periods: sl.periods.slice(), entries: sl.entries.map(e => ({ code: e.subject_abbr, batch: e.batch || '' })) })));
  const all = {};
  api.fitAiCellsToRuledGrid(periods, truth, boxes, all);
  assert.deepStrictEqual(all.missed, []);
  const skipped = ['Mon 5,6,7', 'Thu 3,4', 'Fri 5'];
  const name = c => `${c.day} ${c.periods.join(',')}`;
  const some = {};
  api.fitAiCellsToRuledGrid(periods, truth.filter(c => !skipped.includes(name(c))), boxes, some);
  assert.deepStrictEqual(some.missed.map(name).sort(), skipped.slice().sort());
  assert.ok(some.missed.every(m => m.box.x1 > m.box.x0 && m.box.y1 > m.box.y0));
});

test('the lean left in a photo is measured, so the grid can be straightened before the boxes are found', () => {
  const W = 800, H = 500;
  const flat = new Uint8Array(W * H).fill(230);
  const bar = (x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) flat[y * W + x] = 20; };
  [60, 160, 260, 360, 440].forEach(y => bar(60, y, 740, y + 1));
  [60, 300, 520, 740].forEach(x => bar(x, 60, x + 1, 441));
  const turn = (g, deg) => {
    const r = deg * Math.PI / 180, s = Math.sin(r), c = Math.cos(r), out = new Uint8Array(W * H).fill(230);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const dx = x - W / 2, dy = y - H / 2;
      const sx = Math.round(dx * c + dy * s + W / 2), sy = Math.round(-dx * s + dy * c + H / 2);
      if (sx >= 0 && sy >= 0 && sx < W && sy < H) out[y * W + x] = g[sy * W + sx];
    }
    return out;
  };
  assert.strictEqual(api.estimateRuledSkew(flat, W, H), 0);
  const tilted = turn(flat, 2);
  const angle = api.estimateRuledSkew(tilted, W, H);
  assert.ok(Math.abs(angle + 2) <= 0.2, `measured ${angle}`);
  assert.strictEqual(api.findRuledCells(turn(tilted, angle), W, H).length, 12);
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

{
  // The second look: every skipped box goes into one small picture and one
  // AI call; a box read as blank or as a break adds nothing.
  const draws = [];
  const fakeCanvas = () => ({ width: 0, height: 0, toDataURL: () => 'data:image/jpeg;base64,QUFB',
    getContext: () => ({ fillRect() {}, fillText() {}, drawImage: (...a) => draws.push(a) }) });
  const realCreate = document.createElement;
  document.createElement = fakeCanvas;
  const calls = [];
  api.AIService.extractStructuredFromImage = async (b64, mime, prompt) => {
    calls.push({ b64, mime, prompt });
    return { schedule: [
      { cell: 1, entries: [{ code: 'MDM', subject: 'Multidisciplinary Minor' }] },
      { cell: 2, entries: [] },
      { cell: 3, entries: [{ code: 'Recess', subject: 'Recess' }] },
    ] };
  };
  const box = { x0: 10, y0: 10, x1: 110, y1: 50 };
  const missed = [
    { day: 'Mon', periods: [5, 6, 7], box }, { day: 'Thu', periods: [3, 4], box }, { day: 'Fri', periods: [5], box },
  ];
  const got = await api.readMissedCells(fakeCanvas(), missed);
  assert.deepStrictEqual(got, [{ day: 'Mon', periods: [5, 6, 7], entries: [{ code: 'MDM', subject: 'Multidisciplinary Minor' }] }]);
  assert.strictEqual(calls.length, 1);
  assert.strictEqual(calls[0].b64, 'QUFB');
  assert.ok(/3 cells/.test(calls[0].prompt));
  assert.strictEqual(draws.length, 3);
  // Too many skipped boxes means the grid was misread: no extra call.
  assert.deepStrictEqual(await api.readMissedCells(fakeCanvas(), Array(7).fill(missed[0])), []);
  assert.strictEqual(calls.length, 1);
  // A failed call keeps the first reading as it was.
  api.AIService.extractStructuredFromImage = async () => { throw new Error('quota'); };
  const realWarn = console.warn;
  console.warn = () => {};
  assert.deepStrictEqual(await api.readMissedCells(fakeCanvas(), missed), []);
  console.warn = realWarn;
  document.createElement = realCreate;
  passed++;
  console.log('✓ skipped boxes are read again in one small AI call');
}

console.log(`\n${passed} passed`);
process.exit(0);
