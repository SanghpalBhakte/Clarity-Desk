import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { withTimetableOcr } from './lazy-modules.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// Joined subject names from the on-phone grid reader. reconstructTimetable2DGrid
// cleans each cell name, which moves the first room into `room`; the row also
// carries the raw cell text (`scanText`) so the scan review can still spot two
// rooms. tests/scan-review.spec.ts uses this exact output as its fixture.
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

const localStorageData = {};
globalThis.localStorage = {
  getItem: (k) => localStorageData[k] !== undefined ? localStorageData[k] : null,
  setItem: (k, v) => { localStorageData[k] = String(v); },
  removeItem: (k) => { delete localStorageData[k]; },
  clear: () => { Object.keys(localStorageData).forEach(k => delete localStorageData[k]); }
};

globalThis.requestAnimationFrame = (cb) => setTimeout(cb, 0);
globalThis.cancelAnimationFrame = (id) => clearTimeout(id);
globalThis.window = globalThis;

class FakeImage {
  set src(v) {
    this._src = v;
    this.width = 1600;
    this.height = 1174;
    if (this.onload) this.onload();
  }
  get src() { return this._src; }
}
globalThis.Image = FakeImage;

function makeFakeCanvas() {
  return {
    _width: 1, _height: 1,
    get width() { return this._width; },
    set width(v) { this._width = v; },
    get height() { return this._height; },
    set height(v) { this._height = v; },
    getContext: () => ({
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      drawImage: () => {},
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w) * Math.max(1, h) * 4).fill(180) }),
      putImageData: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      fillRect: () => {}
    }),
    toDataURL: (mime) => `data:${mime || 'image/png'};base64,FAKE`
  };
}

globalThis.document = {
  getElementById: (id) => ({
    id, style: {}, classList: { add: () => {}, remove: () => {} },
    appendChild: () => {}, remove: () => {}, focus: () => {}, value: '', textContent: '',
    querySelector: () => null
  }),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  createElement: (tag) => tag === 'canvas' ? makeFakeCanvas() : {
    tagName: tag, style: {}, classList: { add: () => {}, remove: () => {} },
    appendChild: () => {}, remove: () => {}, addEventListener: () => {}, removeEventListener: () => {}
  },
  body: { appendChild: () => {} }
};

let codeToRun = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: 'Test Student', batch: 'A1', roll: '101' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = [];
  const NOTICES = [];
  const QUICK_LINKS = [];
`);

const sandboxCode = `
  ${withTimetableOcr(codeToRun)}

  return {
    reconstructTimetable2DGrid,
    extractTimetableFromImage,
    AIService
  };
`;

function createSandbox() {
  return new Function(sandboxCode)();
}

let passed = 0;
let total = 0;
const errors = [];

function check(name, testFn) {
  total++;
  const res = testFn();
  return Promise.resolve(res).then(
    (r) => {
      if (r === true || r === undefined) {
        console.log(`✓ [PASS] ${name}`);
        passed++;
      } else {
        console.error(`✗ [FAIL] ${name}: ${r}`);
        errors.push({ name, error: r });
      }
    },
    (e) => {
      console.error(`✗ [ERROR] ${name}: ${e.stack || e}`);
      errors.push({ name, error: e.message });
    }
  );
}
function w(text, x0, y0, x1, y1) {
  return { text, bbox: { x0, y0, x1, y1 }, confidence: 92 };
}
function cell(text) {
  const words = [w('Monday', 20, 100, 90, 130), w('9:00 - 10:00', 150, 30, 300, 60)];
  let x = 150;
  for (const t of text.split(' ')) { words.push(w(t, x, 100, x + t.length * 9, 120)); x += t.length * 9 + 6; }
  return { words };
}

async function main() {
  await check('1. A cell holding two lab groups keeps its raw text, though the first room moved to room', () => {
    const rows = createSandbox().reconstructTimetable2DGrid(cell('DBMS Lab A-101 then CN Lab B-202'), []).schedule;
    if (rows.length !== 1) return `expected 1 row, got ${JSON.stringify(rows)}`;
    const r = rows[0];
    if (r.subject !== 'DBMS then CN B-202 Lab' || r.room !== 'A-101') return `clean-up changed: ${JSON.stringify(r)} (update tests/scan-review.spec.ts's fixture too)`;
    if (r.scanText !== 'DBMS Lab A-101 then CN Lab B-202') return `scanText missing or wrong: ${JSON.stringify(r)}`;
    return true;
  });

  await check('2. A plain cell carries its text and reads as before', () => {
    const rows = createSandbox().reconstructTimetable2DGrid(cell('Database Management Systems'), []).schedule;
    if (rows.length !== 1) return `expected 1 row, got ${JSON.stringify(rows)}`;
    if (rows[0].scanText !== 'Database Management Systems') return `scanText: ${JSON.stringify(rows[0])}`;
    if (!/Database Management Systems/.test(rows[0].subject)) return `subject: ${rows[0].subject}`;
    return true;
  });

  await check('3. "Laboratory" and "Practicals" scan as a lab; a plain name stays a lecture', () => {
    const read = (t) => createSandbox().reconstructTimetable2DGrid(cell(t), []).schedule[0] || {};
    for (const t of ['Applied Physics Laboratory', 'Applied Physics Practicals']) {
      if (read(t).type !== 'lab' || read(t).subject !== 'Applied Physics Lab') return `${t}: ${JSON.stringify(read(t))}`;
    }
    return read('Applied Physics').type === 'lecture' ? true : JSON.stringify(read('Applied Physics'));
  });

  console.log(`\n${passed}/${total} passed`);
  if (errors.length) process.exit(1);
}
main();
