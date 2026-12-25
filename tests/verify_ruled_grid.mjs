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
const api = new Function(`${withTimetableOcr(app)}\nreturn { findRuledCells, parseRuledCellText, readRuledLegends, layoutRuledTimetable, layoutRuledByLines, expandGridCellsToScheduleRows, fitAiCellsToRuledGrid, estimateRuledSkew, readMissedCells, lightPageArea, AIService };`)();

let passed = 0;
const test = async (name, fn) => { await fn(); passed++; console.log(`✓ ${name}`); };

// The class times printed on the sample-07 photo, breaks after class 2 and 4.
// The repair needs them, or the printed day names, before it changes anything.
const SAMPLE_07_TIMES = [['10:00 AM', '11:00 AM'], ['11:00 AM', '12:00 PM'], ['12:45 PM', '1:45 PM'], ['1:45 PM', '2:45 PM'],
  ['3:00 PM', '4:00 PM'], ['4:00 PM', '5:00 PM'], ['5:00 PM', '6:00 PM']].map(([start, end], i) => ({ n: i + 1, start, end }));

await test('the printed lines give the AI\'s cut-short cells their full length (boxes found on a real tilted phone photo)', async () => {
  const boxes = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/sample-07-ruled-boxes.json`, 'utf8'));
  const periods = SAMPLE_07_TIMES;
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
  const got = (await api.fitAiCellsToRuledGrid(periods, ai, boxes))
    .map(c => `${c.day} ${c.periods.join(',')} ${c.entries.map(e => e.code + (e.batch ? '-' + e.batch : '')).join(' ')}`);
  assert.deepStrictEqual(got, [
    'Mon 2 AI', 'Mon 5,6,7 MDM', 'Tue 3,4 APP', 'Tue 5,6,7 OE-3',
    'Wed 1,2 OOP-B2 BDAV-A2 APP-C2', 'Wed 5 OOP', 'Thu 6 ES', 'Sat 1,2 AEC',
  ]);
});

await test('the line check leaves the AI\'s reading alone when the lines don\'t match it', async () => {
  const boxes = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/sample-07-ruled-boxes.json`, 'utf8'));
  const ai = [{ day: 'Mon', periods: [6], entries: [{ code: 'MDM' }] }];
  // A header with a different number of class columns than the photo has.
  assert.deepStrictEqual(await api.fitAiCellsToRuledGrid(SAMPLE_07_TIMES.slice(0, 3), ai, boxes), ai);
  assert.deepStrictEqual(await api.fitAiCellsToRuledGrid(SAMPLE_07_TIMES, ai, []), ai);
});

await test('written boxes the AI skipped are reported, and none when it read everything', async () => {
  const boxes = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/sample-07-ruled-boxes.json`, 'utf8'));
  const periods = SAMPLE_07_TIMES;
  const expected = JSON.parse(fs.readFileSync(`${ROOT}/timetable-test-kit/expected-output/sample-07.json`, 'utf8'));
  const DN = { monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat' };
  const truth = Object.entries(expected.grid).flatMap(([d, slots]) => slots.map(sl => ({
    day: DN[d], periods: sl.periods.slice(), entries: sl.entries.map(e => ({ code: e.subject_abbr, batch: e.batch || '' })) })));
  const all = {};
  await api.fitAiCellsToRuledGrid(periods, truth, boxes, all);
  assert.deepStrictEqual(all.missed, []);
  const skipped = ['Mon 5,6,7', 'Thu 3,4', 'Fri 5'];
  const name = c => `${c.day} ${c.periods.join(',')}`;
  const some = {};
  await api.fitAiCellsToRuledGrid(periods, truth.filter(c => !skipped.includes(name(c))), boxes, some);
  assert.deepStrictEqual(some.missed.map(name).sort(), skipped.slice().sort());
  assert.ok(some.missed.every(m => m.box.x1 > m.box.x0 && m.box.y1 > m.box.y0));
});

// ── The line repair on a drawn table ──────────────────────────
// Six days down, six class columns with a break after 2 and after 4, two
// header rows, all as real pixels so the line finder and the divider check
// run as they do on a photo. CLASSES lists every class: day, first, last, code.
const WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIMES = [['10:00 AM', '11:00 AM'], ['11:00 AM', '12:00 PM'], ['12:45 PM', '1:45 PM'], ['1:45 PM', '2:45 PM'], ['3:00 PM', '4:00 PM'], ['4:00 PM', '5:00 PM']]
  .map(([start, end], i) => ({ n: i + 1, start, end }));
const CLASSES = [
  ['Mon', 1, 1, 'M1'], ['Mon', 2, 2, 'PH'], ['Mon', 3, 4, 'OE'], ['Mon', 5, 6, 'MDM'],
  ['Tue', 1, 2, 'CH'], ['Tue', 3, 3, 'M1'], ['Tue', 4, 4, 'EG'], ['Tue', 5, 6, 'WS'],
  ['Wed', 1, 1, 'PH'], ['Wed', 2, 2, 'M1'], ['Wed', 3, 3, 'CH'], ['Wed', 4, 4, 'PH'], ['Wed', 5, 5, 'EG'],
  ['Thu', 1, 2, 'EG'], ['Thu', 3, 4, 'CP'], ['Thu', 5, 5, 'CH'], ['Thu', 6, 6, 'M1'],
  ['Fri', 1, 2, 'CP'], ['Fri', 3, 3, 'EG'], ['Fri', 4, 4, 'CH'], ['Fri', 5, 6, 'PH'],
  ['Sat', 1, 1, 'EG'], ['Sat', 2, 2, 'CP'], ['Sat', 3, 4, 'WS'],
];
const COLS = [40, 150, 300, 450, 520, 670, 820, 890, 1040, 1190];   // day | 1 2 | break | 3 4 | break | 5 6
const CLASS_COL = [0, 1, 2, 4, 5, 7, 8];                            // class number -> its column
const ROW = d => 130 + WEEK.indexOf(d) * 60;
function drawTable({ hide = [] } = {}) {
  const W = 1240, H = 540, gray = new Uint8Array(W * H).fill(230);
  const bar = (x0, y0, x1, y1, v = 20) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) gray[y * W + x] = v; };
  const write = (x0, x1, y0, y1) => { const mx = Math.round((x0 + x1) / 2), my = Math.round((y0 + y1) / 2); for (let k = -2; k < 3; k++) bar(mx + k * 9, my - 6, mx + k * 9 + 3, my + 6); };
  const box = (x0, x1, y0, y1, ink = true) => { bar(x0, y0, x1, y0 + 1); bar(x0, y1, x1, y1 + 1); bar(x0, y0, x0 + 1, y1); bar(x1, y0, x1 + 1, y1); if (ink) write(x0, x1, y0, y1); };
  COLS.slice(0, -1).forEach((x, c) => {
    const isClass = CLASS_COL.indexOf(c) > 0;
    if (isClass) { box(x, COLS[c + 1], 50, 90); box(x, COLS[c + 1], 90, 130); } else box(x, COLS[c + 1], 50, 130);
  });
  WEEK.forEach(d => {
    box(COLS[0], COLS[1], ROW(d), ROW(d) + 60);
    [3, 6].forEach(c => box(COLS[c], COLS[c + 1], ROW(d), ROW(d) + 60, false));
    for (let n = 1; n <= 6; n++) if (!CLASSES.some(c => c[0] === d && n >= c[1] && n <= c[2])) box(COLS[CLASS_COL[n]], COLS[CLASS_COL[n] + 1], ROW(d), ROW(d) + 60, false);
  });
  CLASSES.forEach(([d, a, b]) => box(COLS[CLASS_COL[a]], COLS[CLASS_COL[b] + 1], ROW(d), ROW(d) + 60));
  hide.forEach(([x0, y0, x1, y1]) => bar(x0, y0, x1, y1, 230));       // glare: the line is gone
  const boxes = api.findRuledCells(gray, W, H);
  boxes.lum = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 255 : gray[y * W + x]);
  return boxes;
}
const cellsOf = list => list.map(([day, a, b, code]) => ({ day, periods: Array.from({ length: b - a + 1 }, (_, i) => a + i), entries: [{ code }] }));
const cutShort = list => cellsOf(list).map(c => ({ ...c, periods: c.periods.slice(0, 1) }));
const say = cells => cells.map(c => `${c.day} ${c.periods.join()} ${c.entries.map(e => e.code + (e.batch ? '-' + e.batch : '')).join('+')}`).sort();
const FULL = say(cellsOf(CLASSES));
// What readPrintedDays returns; rows 0 and 1 are the header.
const names = (...days) => async () => days.map(day => ({ day, row: 2 + WEEK.indexOf(day) }));

await test('every cut-short class gets its full length back, and nothing is marked unclear', async () => {
  const report = {};
  assert.deepStrictEqual(say(await api.fitAiCellsToRuledGrid(TIMES, cutShort(CLASSES), drawTable(), report)), FULL);
  assert.deepStrictEqual(report.missed, []);
  assert.ok(!report.linesUnclear);
});

await test('a break in the day-name column\'s line does not switch the repair off', async () => {
  const boxes = drawTable({ hide: [[36, 210, 46, 222], [146, 262, 156, 272]] });
  assert.deepStrictEqual(say(await api.fitAiCellsToRuledGrid(TIMES, cutShort(CLASSES), boxes)), FULL);
});

await test('a steep table is straightened by pairing each box with its closest neighbour (boxes found in sample-09)', async () => {
  // It leans so far that a box also touches the row below its neighbour.
  const boxes = JSON.parse(fs.readFileSync(`${ROOT}/tests/fixtures/sample-09-steep-boxes.json`, 'utf8'));
  const { grid, periods } = JSON.parse(fs.readFileSync(`${ROOT}/timetable-test-kit/expected-output/sample-09.json`, 'utf8'));
  const times = periods.filter(p => p.type === 'class').map((p, i) => ({ n: i + 1, start: p.start, end: p.end }));
  const all = Object.entries(grid).flatMap(([d, slots]) => slots.filter(sl => sl.entries.length).map(sl => (
    { day: d[0].toUpperCase() + d.slice(1, 3), periods: sl.periods.slice(), entries: sl.entries.map(e => ({ code: e.subject_abbr })) })));
  assert.strictEqual(all.length, 24);
  const seen = async () => ['Mon', 'Thu'].map(day => ({ day, row: 1 + WEEK.indexOf(day) }));
  const report = {}, skip = all.find(c => c.day === 'Wed' && c.periods[0] === 2);
  await api.fitAiCellsToRuledGrid(times, all.filter(c => c !== skip), boxes, report, seen);
  assert.ok(!report.linesUnclear);
  assert.deepStrictEqual(report.missed.map(m => [m.day, m.periods]), [['Wed', [2]]]);
});

await test('a class whose box ran into the row above is not read a second time', async () => {
  // The line over Monday's first class is gone: header and class are one box.
  const boxes = drawTable({ hide: [[153, 126, 297, 134]] }), report = {};
  assert.ok(boxes.some(b => b.x0 > 145 && b.x1 < 305 && b.y0 < 100 && b.y1 > 180), 'the line finder must see one box here, or this test checks nothing');
  const got = await api.fitAiCellsToRuledGrid(TIMES, cellsOf(CLASSES), boxes, report);
  assert.deepStrictEqual(say(got), FULL);
  assert.deepStrictEqual(report.missed, []);
  // If the AI did skip it, it is still read again.
  const skipped = {};
  await api.fitAiCellsToRuledGrid(TIMES, cellsOf(CLASSES.slice(1)), boxes, skipped, names('Tue', 'Fri'));
  assert.deepStrictEqual(skipped.missed.map(m => [m.day, m.periods]), [['Mon', [1]]]);
});

await test('two classes stay apart when glare opens a hole in the line between them', async () => {
  // Saturday 1 | 2: the foot of the divider is gone, so the two boxes read as one.
  const boxes = drawTable({ hide: [[296, ROW('Sat') + 48, 306, ROW('Sat') + 58]] });
  const one = boxes.find(b => b.y0 > ROW('Sat') && b.x0 < 160 && b.x1 > 440);
  assert.ok(one, 'the line finder must see one box here, or this test checks nothing');
  const onlySecond = CLASSES.filter(c => !(c[0] === 'Sat' && c[1] === 1));
  const got = say(await api.fitAiCellsToRuledGrid(TIMES, cutShort(onlySecond), boxes));
  assert.ok(got.includes('Sat 2 CP'), got.filter(x => /^Sat/.test(x)).join(' | '));
});

await test('the same table with the days across the top is repaired too', async () => {
  const b = drawTable(), turned = b.map(c => ({ ...c, x0: c.y0, x1: c.y1, y0: c.x0, y1: c.x1 }));
  turned.lum = (x, y) => b.lum(y, x);
  assert.deepStrictEqual(say(await api.fitAiCellsToRuledGrid(TIMES, cutShort(CLASSES), turned)), FULL);
  // A class the AI skipped is cut out of the photo as it is, not on its side.
  const report = {};
  await api.fitAiCellsToRuledGrid(TIMES, cutShort(CLASSES.filter(c => !(c[0] === 'Mon' && c[1] === 5))), turned, report);
  assert.deepStrictEqual(report.missed.map(m => [m.day, m.periods]), [['Mon', [5, 6]]]);
  const { box } = report.missed[0];
  assert.ok(box.y1 - box.y0 > 250 && box.x1 - box.x0 < 70, JSON.stringify(box));
});

await test('without proof nothing changes, and the review is told the lines were unclear', async () => {
  // No printed times, so the breaks prove nothing; and no day name could be read.
  const noTimes = TIMES.map(p => ({ n: p.n })), report = {}, ai = cutShort(CLASSES);
  assert.deepStrictEqual(await api.fitAiCellsToRuledGrid(noTimes, ai, drawTable(), report, async () => []), ai);
  assert.strictEqual(report.linesUnclear, true);
  // One name that disagrees is not proof either, whatever the times say.
  const wrong = async () => [{ day: 'Tue', row: 2 }];
  assert.deepStrictEqual(await api.fitAiCellsToRuledGrid(TIMES, ai, drawTable(), {}, wrong), ai);
  // Two names that agree are.
  assert.deepStrictEqual(say(await api.fitAiCellsToRuledGrid(noTimes, ai, drawTable(), {}, names('Tue', 'Fri'))), FULL);
  // Nothing to repair: nothing to warn about.
  const fine = {};
  await api.fitAiCellsToRuledGrid(noTimes, cellsOf(CLASSES), drawTable(), fine, async () => []);
  assert.ok(!fine.linesUnclear);
});

await test('every class one day off goes back to its printed day, marked Check', async () => {
  const moved = CLASSES.filter(c => c[0] !== 'Sat').map(([d, ...rest]) => [WEEK[WEEK.indexOf(d) + 1], ...rest]);
  const got = await api.fitAiCellsToRuledGrid(TIMES, cutShort(moved), drawTable(), {}, names('Mon', 'Wed', 'Thu'));
  assert.deepStrictEqual(say(got), say(cellsOf(CLASSES.filter(c => c[0] !== 'Sat'))));
  assert.ok(got.every(c => c.entries.every(e => e.isUncertain)));
});

await test('two subjects in one printed box are never joined or widened, only marked Check', async () => {
  const ai = cutShort(CLASSES).filter(c => !(c.day === 'Fri' && c.periods[0] === 5))
    .concat([{ day: 'Fri', periods: [5], entries: [{ code: 'PH' }] }, { day: 'Fri', periods: [6], entries: [{ code: 'EG' }] }]);
  const before = JSON.stringify(ai), got = await api.fitAiCellsToRuledGrid(TIMES, ai, drawTable());
  const pair = got.filter(c => c.day === 'Fri' && c.periods[0] >= 5);
  assert.deepStrictEqual(say(pair), ['Fri 5 PH', 'Fri 6 EG']);
  assert.ok(pair.every(c => c.entries.every(e => e.isUncertain)));
  assert.ok(!got.find(c => c.day === 'Mon').entries[0].isUncertain, 'only the two in that box');
  assert.strictEqual(JSON.stringify(ai), before, 'the answer passed in is left as it was');
});

await test('lab groups sharing a box all get the whole box', async () => {
  const ai = cutShort(CLASSES).filter(c => !(c.day === 'Tue' && c.periods[0] === 5))
    .concat([{ day: 'Tue', periods: [5], entries: [{ code: 'WS', batch: 'A1' }] }, { day: 'Tue', periods: [6], entries: [{ code: 'CP', batch: 'B1' }] }]);
  const got = await api.fitAiCellsToRuledGrid(TIMES, ai, drawTable());
  assert.deepStrictEqual(say(got.filter(c => c.day === 'Tue' && c.periods.includes(5))), ['Tue 5,6 WS-A1+CP-B1']);
  // The AI sometimes writes the group into the name instead.
  const named = JSON.parse(JSON.stringify(ai).replace('"code":"WS","batch":"A1"', '"code":"WS-A1"').replace('"code":"CP","batch":"B1"', '"code":"CP","subject":"C Programming (B1)"'));
  const again = await api.fitAiCellsToRuledGrid(TIMES, named, drawTable());
  assert.deepStrictEqual(say(again.filter(c => c.day === 'Tue' && c.periods.includes(5))), ['Tue 5,6 WS-A1+CP']);
});

await test('trying a fit never changes the answer passed in, even for lab groups with uneven hours', async () => {
  // Tuesday's box is classes 1-2; the first group was read as 1-3, the second as 2.
  const ai = cutShort(CLASSES).filter(c => !(c.day === 'Tue' && c.periods[0] <= 3))
    .concat([{ day: 'Tue', periods: [1, 2, 3], entries: [{ code: 'CH', batch: 'A1' }] }, { day: 'Tue', periods: [2], entries: [{ code: 'CP', batch: 'B1' }] }]);
  const before = JSON.stringify(ai), groups = cells => say(cells.filter(c => c.day === 'Tue' && c.periods[0] <= 2));
  // One day name that disagrees: the repair is turned down.
  const rejected = await api.fitAiCellsToRuledGrid(TIMES, ai, drawTable(), {}, async () => [{ day: 'Tue', row: 2 }]);
  assert.strictEqual(JSON.stringify(ai), before);
  assert.deepStrictEqual(groups(rejected), ['Tue 1,2,3 CH-A1', 'Tue 2 CP-B1']);
  // Accepted: the second group still never takes on the first one's extra hour.
  assert.deepStrictEqual(groups(await api.fitAiCellsToRuledGrid(TIMES, ai, drawTable())), ['Tue 1,2,3 CH-A1', 'Tue 2 CP-B1']);
  assert.strictEqual(JSON.stringify(ai), before);
});

await test('a light page on a dark screen is cut out; a dark screenshot, a normal photo and one in shadow are left whole', () => {
  // 100 x 200 pictures. shade(x, y) is the grey at that spot.
  const areaOf = shade => {
    const real = document.createElement;
    document.createElement = () => ({ getContext: () => ({ drawImage() {}, getImageData: (x, y, w, h) => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let i = 0; i < w * h; i++) data.fill(shade(i % w, Math.floor(i / w)), i * 4, i * 4 + 3);
      return { data };
    } }) });
    try { const a = api.lightPageArea({ width: 100, height: 200 }); return [a.x, a.y, a.w, a.h]; } finally { document.createElement = real; }
  };
  const writing = (x, y) => x % 9 === 0 && y % 7 < 3;
  assert.deepStrictEqual(areaOf((x, y) => (y >= 70 && y < 130 ? (writing(x, y) ? 30 : 200) : 10)), [0, 70, 100, 60]);
  assert.deepStrictEqual(areaOf((x, y) => (writing(x, y) ? 230 : 20)), [0, 0, 100, 200]);
  assert.deepStrictEqual(areaOf((x, y) => (writing(x, y) ? 30 : 200)), [0, 0, 100, 200]);
  // Half the page in shadow: that half holds classes too, so nothing is cut off.
  assert.deepStrictEqual(areaOf((x, y) => (y < 60 ? 150 : 70)), [0, 0, 100, 200]);
});

await test('the lean left in a photo is measured, so the grid can be straightened before the boxes are found', () => {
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

await test('a merged cell comes out as one wide box, and empty cells have no ink', () => {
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

await test('one entry per lab group, with or without the branch in the middle', () => {
  assert.deepStrictEqual(api.parseRuledCellText('QA - A2 (ABC) WEB - B2 (DEF)\nDB - C2 (GHI)').map(e => [e.subject, e.batch, e.teacher]),
    [['QA', 'A2', 'ABC'], ['WEB', 'B2', 'DEF'], ['DB', 'C2', 'GHI']]);
  assert.deepStrictEqual(api.parseRuledCellText('DS-AI-B2 (ABC)').map(e => [e.subject, e.batch]), [['DS', 'B2']]);
});

await test('a group the pattern could not read marks the rest for checking', () => {
  assert.ok(api.parseRuledCellText('QA - A2 (ABC) WEB B2 DEF').every(e => e.guessed));
});

await test('subject and teacher initials, stray marks and breaks', () => {
  assert.deepStrictEqual(api.parseRuledCellText('Al\nViL'), [{ subject: 'AI', batch: '', teacher: 'VIL' }]);
  assert.deepStrictEqual(api.parseRuledCellText('WEB LECT. ABC |'), [{ subject: 'WEB', batch: '', teacher: 'ABC' }]);
  assert.deepStrictEqual(api.parseRuledCellText('OE - 3'), [{ subject: 'OE-3', batch: '', teacher: '' }]);
  assert.deepStrictEqual(api.parseRuledCellText('Recess'), []);
  assert.strictEqual(api.parseRuledCellText('Open Elective 1')[0].subject, 'Open Elective 1');
  assert.deepStrictEqual(api.parseRuledCellText('OE 3 ABC'), [{ subject: 'OE 3', batch: '', teacher: 'ABC' }]);
});

await test('legends come from neighbouring cells', () => {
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

await test('a cell covers every period column inside it; recess columns have none', () => {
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

// The drawn table as the phone reads it, cell by cell. `misread` replaces a
// cell's text: by day name, or by the time printed over a class ("t3").
function readTable(misread = {}) {
  return drawTable().filter(c => c.hasInk).map(c => {
    const x = (c.x0 + c.x1) / 2, y = (c.y0 + c.y1) / 2;
    const n = CLASS_COL.findIndex((col, i) => i > 0 && x > COLS[col] && x < COLS[col + 1]), day = WEEK.find(d => y > ROW(d) && y < ROW(d) + 60);
    const col = COLS.findIndex((at, i) => x > at && x < COLS[i + 1]);
    let text = 'RECESS', key = '';
    if (!day && n > 0) { text = y < 90 ? TIMES[n - 1].start : TIMES[n - 1].end; key = `t${n}`; }
    else if (col === 0) { text = day ? { Mon: 'MONDAY', Tue: 'TUESDAY', Wed: 'WEDNESDAY', Thu: 'THURSDAY', Fri: 'FRIDAY', Sat: 'SATURDAY' }[day] : 'DAY'; key = day; }
    else if (day) text = CLASSES.find(k => k[0] === day && x > COLS[CLASS_COL[k[1]]] && x < COLS[CLASS_COL[k[2]] + 1])[3];
    return { ...c, confidence: 90, text: misread[key] === undefined ? text : misread[key] };
  });
}
const laidOut = layout => layout.schedule.map(c => `${c.day} ${c.periods.join()} ${c.entries.map(e => e.subject).join('+')}`).sort();

await test('on the phone: a clear table is laid out by its lines, with nothing worked out', () => {
  const layout = api.layoutRuledByLines(readTable());
  assert.deepStrictEqual(layout.periods, TIMES);
  assert.deepStrictEqual(laidOut(layout), FULL);
  assert.ok(layout.schedule.every(c => !c.filled));
});

await test('on the phone: unread day names and times come from their neighbours, and only those classes are marked', () => {
  const layout = api.layoutRuledByLines(readTable({ Mon: 'M0N0Y', Wed: '', Sat: 'SRTUADY', t2: '1l:OO', t4: '' }));
  assert.deepStrictEqual(layout.periods, TIMES);
  assert.deepStrictEqual(laidOut(layout), FULL);
  const marked = layout.schedule.filter(c => c.filled).map(c => `${c.day} ${c.periods.join()}`).sort();
  const should = CLASSES.filter(([d, a, b]) => ['Mon', 'Wed', 'Sat'].includes(d) || (a <= 2 && b >= 2) || (a <= 4 && b >= 4));
  assert.deepStrictEqual(marked, should.map(([d, a, b]) => `${d} ${a === b ? a : `${a},${b}`}`).sort());
});

await test('on the phone: 24-hour times and a class number beside the time are read as printed', () => {
  const to24 = t => { const [, h, m, half] = t.match(/(\d+):(\d+) (\w)/); return `${+h % 12 + (half === 'P' ? 12 : 0)}:${m}`; };
  const header = (cells, text) => cells.map(c => { const t = String(c.text).match(/^\d+:\d+ [AP]M$/); return t ? { ...c, text: text(c) } : c; });
  const clock = api.layoutRuledByLines(header(readTable(), c => to24(c.text)));
  assert.deepStrictEqual(clock && clock.periods, TIMES);
  assert.ok(clock.schedule.every(c => !c.filled));
  // "1 10:00 AM" is class 1 at 10, not 1:10.
  const top = Math.min(...readTable().filter(c => /^\d+:\d+ [AP]M$/.test(c.text)).map(c => c.y0));
  let n = 0;
  const numbered = api.layoutRuledByLines(header(readTable(), c => (c.y0 === top ? `${++n} ${c.text}` : c.text)));
  assert.deepStrictEqual(numbered && numbered.periods, TIMES);
  assert.ok(numbered.schedule.every(c => !c.filled));
});

await test('on the phone: a date or a word in the title over the table is never a class time or a break', () => {
  // Wider than a column, with its middle over class 3.
  const cells = readTable(), x0 = COLS[1] + 4, x1 = 1160, y1 = Math.min(...cells.map(c => c.y0)) - 6;
  for (const text of ['Semester II (w.e.f. 30/12/2025)', 'DIRECTOR, IT']) {
    const layout = api.layoutRuledByLines([{ x0, x1, y0: y1 - 80, y1, hasInk: true, confidence: 90, text }, ...cells]);
    assert.deepStrictEqual(layout && layout.periods, TIMES, text);
    assert.ok(layout.schedule.every(c => !c.filled), text);
  }
});

await test('on the phone: a comma read for the dot in a time still counts', () => {
  const layout = api.layoutRuledByLines(readTable().map(c => ({ ...c, text: /^\d+:\d+ [AP]M$/.test(c.text) ? c.text.replace(':', ',') : c.text })));
  assert.deepStrictEqual(layout && layout.periods, TIMES);
  assert.ok(layout.schedule.every(c => !c.filled));
});

await test('on the phone: classes that end five minutes early keep that gap when a time is worked out', () => {
  const early = { '11:00 AM': '10:55 AM', '12:00 PM': '11:55 AM', '1:45 PM': '1:40 PM', '2:45 PM': '2:40 PM', '4:00 PM': '3:55 PM' };
  const cells = readTable({ t6: '' }), top = Math.min(...cells.filter(c => /[AP]M$/.test(c.text)).map(c => c.y0));
  const layout = api.layoutRuledByLines(cells.map(c => ({ ...c, text: c.y0 !== top && early[c.text] ? early[c.text] : c.text })));
  assert.deepStrictEqual(layout && layout.periods.slice(-2).map(p => [p.start, p.end]), [['3:00 PM', '3:55 PM'], ['4:00 PM', '4:55 PM']]);
});

await test('on the phone: a day split into lines of lab groups under one day name is still one day', () => {
  for (const [parts, name] of [[2, 'TUESDAY'], [2, ''], [3, 'TUESDAY']]) {
    const cells = readTable({ Tue: name }).flatMap(c => {
      const y = (c.y0 + c.y1) / 2, height = (c.y1 - c.y0) / parts;
      if (c.x0 < COLS[1] - 10 || y < ROW('Tue') || y > ROW('Tue') + 60 || c.text === 'RECESS') return [c];
      return Array.from({ length: parts }, (_, i) => ({ ...c, y0: c.y0 + i * height, y1: c.y0 + (i + 1) * height - 3, text: `${c.text}${i}` }));
    });
    const layout = api.layoutRuledByLines(cells), when = l => [...new Set(l.map(t => t.replace(/ \S+$/, '')))];
    assert.deepStrictEqual(when(laidOut(layout)), when(FULL), `${parts} lines, "${name}"`);
    assert.strictEqual(layout.schedule.filter(c => c.day === 'Tue').length, parts * CLASSES.filter(c => c[0] === 'Tue').length);
    assert.ok(layout.schedule.every(c => !!c.filled === (!name && c.day === 'Tue')));
  }
});

await test('on the phone: two day names joined in one unread box are still two days', () => {
  // As on sample-03, where the line between two names is lost: 1.6 days tall.
  const label = d => readTable().find(c => c.x0 < COLS[1] - 10 && c.y0 > ROW(d) - 10 && c.y0 < ROW(d) + 10);
  const tue = label('Tue'), wed = label('Wed'), inset = (wed.y1 - tue.y0 - 1.59 * (tue.y1 - tue.y0)) / 2;
  const cells = readTable().filter(c => !(c.x0 === tue.x0 && (c.y0 === tue.y0 || c.y0 === wed.y0)));
  const layout = api.layoutRuledByLines([...cells, { ...tue, y0: tue.y0 + inset, y1: wed.y1 - inset, text: 'i' }]);
  assert.deepStrictEqual(layout && laidOut(layout), FULL);
  assert.ok(layout.schedule.every(c => !!c.filled === ['Tue', 'Wed'].includes(c.day)));
});

await test('on the phone: day names that disagree about the rows mean no layout by lines', () => {
  // Two rows both read as Friday: the lines cannot settle which is right.
  assert.strictEqual(api.layoutRuledByLines(readTable({ Thu: 'FRIDAY' })), null);
  // A class that reads like a day name has no say: it is not in the day column.
  const at = readTable().findIndex(c => c.x0 > COLS[1] && c.y0 > ROW('Mon') && c.text !== 'RECESS');
  const layout = api.layoutRuledByLines(readTable().map((c, i) => (i === at ? { ...c, text: 'SAT' } : c)));
  assert.strictEqual(layout && layout.schedule.length, CLASSES.length);
});

await test('on the phone: too little read, or times that go backwards, means no layout', () => {
  assert.strictEqual(api.layoutRuledByLines(readTable({ Mon: '', Tue: '', Wed: '', Thu: '', Fri: '' })), null);
  assert.strictEqual(api.layoutRuledByLines(readTable({ t1: '', t2: '', t3: '', t4: '', t5: '', t6: '' })), null);
  assert.strictEqual(api.layoutRuledByLines([{ x0: 0, x1: 100, y0: 0, y1: 20, text: 'Notes' }]), null);
  // Class 3 read as 8 AM, before classes 1 and 2.
  const cells = readTable().map(c => ({ ...c, text: c.text === '12:45 PM' ? '8:00 AM' : c.text === '1:45 PM' && c.x0 < 600 ? '9:00 AM' : c.text }));
  assert.strictEqual(api.layoutRuledByLines(cells), null);
});

await test('no day column means no layout', () => {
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
