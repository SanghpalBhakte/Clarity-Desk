import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
import { withScanners } from './lazy-modules.mjs';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

// JUNO's app (redesigned Dec 2026) shows each course as a card ("P: 18
// A: 1  19 classes") instead of the ERP website's table. With no column
// headings to find, the scan fell through to the line reader, which named
// every course "classes" and turned the "Attend the next 43 classes to reach
// 75%" banner into a course. These fixtures copy the layout of the real
// screens (read by Tesseract line by line) with invented courses, codes,
// teachers and counts.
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

globalThis.document = {
  getElementById: (id) => ({
    id, style: {}, classList: { add: () => {}, remove: () => {} },
    appendChild: () => {}, remove: () => {}, focus: () => {}, value: '', textContent: '', innerHTML: '',
    querySelector: () => null
  }),
  querySelector: () => null,
  querySelectorAll: () => [],
  addEventListener: () => {},
  removeEventListener: () => {},
  createElement: (tag) => ({
    tagName: tag, style: {}, classList: { add: () => {}, remove: () => {} },
    appendChild: () => {}, remove: () => {}, addEventListener: () => {}, removeEventListener: () => {}
  }),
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

codeToRun = withScanners(codeToRun);

const sandboxCode = `
  ${codeToRun}

  return { parseAttendanceCardsFromText, extractAttendanceRowsFromOCR, reconstructAttendanceTableFromGrid, matchScannedRowToSubjects, flagAttendanceScanRows, extractAttendanceRowsViaVision, compareWithSaved, AIService };
`;

function createSandbox() {
  return new Function(sandboxCode)();
}

let passed = 0;
let total = 0;
const errors = [];
async function check(name, testFn) {
  total++;
  try {
    const res = await testFn();
    if (res === true || res === undefined) { console.log(`✓ [PASS] ${name}`); passed++; }
    else { console.error(`✗ [FAIL] ${name}: ${res}`); errors.push(name); }
  } catch (err) {
    console.error(`✗ [ERROR] ${name}: ${err.stack || err}`);
    errors.push(name);
  }
}
const brief = r => `${r.subject}|${r.code}|${r.present}/${r.absent}${r.isUncertain ? '?' : ''}`;

// The top of the screen: the overall ring, then the first cards.
const TOP = `Attendance
Overall attendance
Sem III
68.4%
OVERALL
Present 104
Absent 48
Total classes 152
Attend the next 40 classes to reach 75%.
Course-wise attendance
Technical Writing 90.0%
XYZ51OEL201
Dr.Asha Ramesh Kale
P: 18 A: 2 20 classes
Business Economics and 62.5%
Cost Accounting
XYZ21HSL305
Mr.Rohan Vijay Deshmukh
P: 10 A: 6 16 classes
Environmental 75.0%
Studies
XYZ21CEP306
Ms.Kavita Anil More
P: 15 A: 5 20 classes
Operating Systems 66.7%
XYZ21PCL302
Ms.Neha Prakash Kulkar...`;

// Scrolled further: a card cut off at the top, a lab, and an empty course.
const SCROLLED = `Attendance
P: 10 A: 6 16 classes
Operating Systems 66.7%
XYZ21PCL302
Ms.Neha Prakash Kulkar...
P: 20 A: 10 30 classes
Operating Systems Lab 70.0%
XYZ21PCP302
Ms.Neha Prakash Kulkar...
P: 7 A: 3 10 classes
Soft Skills 0.0%
XYZ32OEL140
Mr.Sachin Dattatray Pawar
P: 0 A: 0 0 classes
Probability and 75.0%
Statistics
XYZ21PCL303`;

await check('A. Every course card on the top screen is read with its own name, code and counts', () => {
  const mod = createSandbox();
  const rows = mod.parseAttendanceCardsFromText(TOP, []);
  const got = rows.map(brief).join(', ');
  const want = 'Technical Writing|XYZ51OEL201|18/2, Business Economics and Cost Accounting|XYZ21HSL305|10/6, Environmental Studies|XYZ21CEP306|15/5';
  if (got !== want) return `got ${got}`;
});

await check('B. The overall figures and the "attend the next N" banner never become a course', () => {
  const mod = createSandbox();
  const rows = mod.parseAttendanceCardsFromText(TOP, []);
  const bad = rows.filter(r => /attend|overall|classes|present|absent/i.test(r.subject) || r.present === 104 || r.present === 40);
  if (bad.length) return `junk rows: ${bad.map(brief).join(', ')}`;
});

await check('C. A card cut off at the top is skipped, and one cut off at the bottom has no counts to read', () => {
  const mod = createSandbox();
  const rows = mod.parseAttendanceCardsFromText(SCROLLED, []);
  const got = rows.map(brief).join(', ');
  const want = 'Operating Systems|XYZ21PCL302|20/10, Operating Systems Lab|XYZ21PCP302|7/3, Soft Skills|XYZ32OEL140|0/0?';
  if (got !== want) return `got ${got}`;
});

await check('D. Common OCR slips on the count line still read: no space after P:, a semicolon, "c1asses"', () => {
  const mod = createSandbox();
  const text = `Course-wise attendance
Technical Writing 90.0%
XYZ51OEL201
Dr.Asha Ramesh Kale
P:18 A;2 20 c1asses`;
  const rows = mod.parseAttendanceCardsFromText(text, []);
  if (rows.map(brief).join() !== 'Technical Writing|XYZ51OEL201|18/2') return `got ${rows.map(brief)}`;
});

await check('E. A percentage read on its own line keeps the whole course name', () => {
  const mod = createSandbox();
  const text = `Course-wise attendance
Business Economics and
62.5%
Cost Accounting
XYZ21HSL305
Mr.Rohan Vijay Deshmukh
P: 10 A: 6 16 classes`;
  const rows = mod.parseAttendanceCardsFromText(text, []);
  if (rows.map(brief).join() !== 'Business Economics and Cost Accounting|XYZ21HSL305|10/6') return `got ${rows.map(brief)}`;
});

await check('F. Counts that disagree with the printed total or percentage are flagged for review', () => {
  const mod = createSandbox();
  const text = `Course-wise attendance
Technical Writing 90.0%
XYZ51OEL201
Dr.Asha Ramesh Kale
P: 16 A: 2 20 classes`;
  const rows = mod.parseAttendanceCardsFromText(text, []);
  if (!rows[0] || !rows[0].isUncertain) return `not flagged: ${rows.map(brief)}`;
});

await check('G. Cards land on the student\'s saved subjects by code', () => {
  const mod = createSandbox();
  const saved = [{ name: 'Tech Writing', code: 'XYZ51OEL201', type: 'theory' }, { name: 'Environmental Studies', code: 'XYZ21CEP306', type: 'theory' }];
  const rows = mod.parseAttendanceCardsFromText(TOP, saved);
  const tw = rows.find(r => r.code === 'XYZ51OEL201');
  if (!tw || tw.subject !== 'Tech Writing' || !tw.matched) return `got ${rows.map(brief)}`;
});

await check('H. The on-phone scan reads card screens through the card reader, not the line reader', async () => {
  const mod = createSandbox();
  const rows = await mod.extractAttendanceRowsFromOCR({ text: TOP, words: [] }, '', 'image/png', 'device');
  if (rows.length !== 3 || rows.some(r => r.subject === 'classes')) return `got ${rows.map(brief)}`;
});

await check('I. The ERP website\'s table text is left to the existing readers', () => {
  const mod = createSandbox();
  const text = `Sr No Course Code Course Name Total Sessions Present Absent Leave Total Count
1 XYZ21PCL302 Operating Systems 60 20 10 0 30`;
  if (mod.parseAttendanceCardsFromText(text, []).length !== 0) return 'card reader claimed a table row';
});

await check('J. Real phone OCR: the P chip is lost, 1 reads as "l", O and 0 swap in the code, junk lines between', async () => {
  // Shaped like Tesseract's text from real JUNO screenshots (Dec 2026):
  // the status bar on top, "& " before the teacher, stray "CE" and ". |"
  // from the card icons, and only "A: n  total classes" on the count line.
  const mod = createSandbox();
  const text = `7:27 ®85 ID Claude Duet 2% 8 44%
< Attendance
A: 3 12 classes
Technical Writing
XYZ510EL201
& Dr.Asha Ramesh Kale
A: l 19 classes
Business Economics and 62.5%
Cost Accounting
XYZ21HSL305
& Mr.Rohan Vijay Deshmukh
CE
. |
A:6 16 classes
Soft Skills 0.0%
XYZ320EL129
& Ms.Neha Suresh Patil
A: 0 0 classes
< Oo —`;
  const rows = mod.parseAttendanceCardsFromText(text, []);
  const want = 'Technical Writing|XYZ51OEL201|18/1,Business Economics and Cost Accounting|XYZ21HSL305|10/6,Soft Skills|XYZ32OEL129|0/0?'; // 0 of 0 is flagged for a look
  if (rows.map(brief).join() !== want) return `got ${rows.map(brief)}`;
  const viaScan = await mod.extractAttendanceRowsFromOCR({ text, words: [] }, '', 'image/png', 'device');
  if (viaScan.length !== 3 || viaScan.some(r => /classes|claude/i.test(r.subject))) return `scan got ${viaScan.map(brief)}`;
});

await check('K. A class total read with a letter for a digit ("l9 classes") still gives the present count', () => {
  const mod = createSandbox();
  const text = `Technical Writing
XYZ51OEL201
& Dr.Asha Ramesh Kale
A: 2 l9 classes`;
  const rows = mod.parseAttendanceCardsFromText(text, []);
  if (rows.map(brief).join() !== 'Technical Writing|XYZ51OEL201|17/2') return `got ${rows.map(brief)}`;
});

await check('L. A wrapped name glued to "and" beside the % pill is split back, single-line names are left alone', () => {
  const mod = createSandbox();
  const text = `Applied Mathematicsand 73.5%
Statistics
XYZ21PCL401
& Ms.Neha Suresh Patil
A: 9 34 classes
Brand Strategy 80.0%
XYZ21PCL402
& Mr.Rohan Vijay Deshmukh
A: 2 10 classes`;
  const rows = mod.parseAttendanceCardsFromText(text, []);
  const want = 'Applied Mathematics and Statistics|XYZ21PCL401|25/9,Brand Strategy|XYZ21PCL402|8/2';
  if (rows.map(brief).join() !== want) return `got ${rows.map(brief)}`;
});

setTimeout(() => {
  console.log(`\n${passed}/${total} checks passed`);
  if (errors.length) process.exit(1);
}, 50);
