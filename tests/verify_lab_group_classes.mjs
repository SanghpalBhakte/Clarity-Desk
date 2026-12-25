// ==================================================================
// Clarity Desk: which classes each Lab group sees in a day (#670)
// ==================================================================
// A student sees the sessions their whole Class shares (General) plus their
// own Lab group's labs, never another group's. Checked through
// getCalendarItems, the one read the calendar and day lists use (Today shows
// the saved timetable, which the timetable preview filters the same way when
// it is saved). One row per student; a new college's naming is one more row.
// ==================================================================
import { loadApp } from './app-loader.mjs';

const MONDAY = '2026-11-09';
const TT = {
  0: [], 2: [], 3: [], 4: [], 5: [], 6: [],
  1: [
    { time: '09:00', end: '10:00', subject: 'Data Structures', type: 'lecture' },                 // General
    { time: '10:00', end: '12:00', subject: 'DS Lab B1', type: 'lab', batches: ['B1'] },
    { time: '10:00', end: '12:00', subject: 'DS Lab B2', type: 'lab', batches: ['B2'] },
    { time: '12:00', end: '13:00', subject: 'Seminar B', type: 'lab', batches: ['B'] },            // all of group B
    { time: '14:00', end: '16:00', subject: 'OS Lab (AI-A2)', type: 'lab' },                     // tag read from the name
    { time: '16:00', end: '17:00', subject: 'Web Lab b3', type: 'lab', batches: ['b3'] },         // tag stored in small letters
    { time: '17:00', end: '18:00', subject: 'Project Lab', type: 'lab', batches: 'B2, C2' },      // tags as one string, not a list
  ],
};
const GENERAL = 'Data Structures';

// [the student's Lab group as stored, the classes they should see, in order]
const CASES = [
  ['B1', [GENERAL, 'DS Lab B1', 'Seminar B']],
  ['B2', [GENERAL, 'DS Lab B2', 'Seminar B', 'Project Lab']],
  ['A2', [GENERAL, 'OS Lab (AI-A2)']],
  ['B3', [GENERAL, 'Seminar B', 'Web Lab b3']],
  ['b1', [GENERAL, 'DS Lab B1', 'Seminar B']],      // typed in small letters
  [' B1 ', [GENERAL, 'DS Lab B1', 'Seminar B']],    // spaces around
  ['all', TT[1].map((c) => c.subject)],             // no Lab group: everything
  ['ALL', TT[1].map((c) => c.subject)],
];

let failed = 0, passed = 0;
for (const [batch, want] of CASES) {
  const app = loadApp(['getCalendarItems']);
  const got = app.getCalendarItems(MONDAY, MONDAY, { tt: TT, batch, tasks: [], holiday: null })
    .filter((i) => i.type === 'class').map((i) => i.title);
  if (JSON.stringify(got) === JSON.stringify(want)) passed++;
  else { failed++; console.log(`✗ [FAIL] Lab group "${batch}":\n    got  ${JSON.stringify(got)}\n    want ${JSON.stringify(want)}`); }
}

// A student who never set a Lab group sees everything (no stored group at all).
{
  const app = loadApp(['getCalendarItems']);
  const got = app.getCalendarItems(MONDAY, MONDAY, { tt: TT, tasks: [], holiday: null }).filter((i) => i.type === 'class').length;
  if (got === TT[1].length) passed++;
  else { failed++; console.log(`✗ [FAIL] no Lab group stored: got ${got} classes, want ${TT[1].length}`); }
}

// Saving a read timetable keeps only the chosen Lab group's classes: this is what Today shows
// afterwards. A lab the online reader tagged in small letters must be saved for its group (#674).
const READ = [
  { day: 'Mon', time: '09:00', end: '10:00', subject: 'Data Structures', code: 'DS', type: 'lecture', batches: [] },
  { day: 'Mon', time: '10:00', end: '12:00', subject: 'DS Lab', code: 'DSL', type: 'lab', batches: ['b2'] },
  { day: 'Mon', time: '10:00', end: '12:00', subject: 'OS Lab', code: 'OSL', type: 'lab', batches: ['B1'] },
];
for (const [batch, want] of [['B2', ['Data Structures', 'DS Lab']], ['B1', ['Data Structures', 'OS Lab']], ['all', ['Data Structures', 'DS Lab', 'OS Lab']]]) {
  const app = loadApp([], { store: {} });
  app.eval("state.currentPage='none';renderPage=()=>{};showUndoToast=()=>{}");
  app.eval(`pendingExtractedSchedule = ${JSON.stringify(READ)}; selectedTimetablePreviewBatch = ${JSON.stringify(batch)};`);
  app.eval('window.confirmSaveExtractedTimetable()');
  const saved = (JSON.parse(app.store.cos_custom_timetable || '{}')[1] || []).map((c) => c.subject);
  if (JSON.stringify(saved) === JSON.stringify(want)) passed++;
  else { failed++; console.log(`✗ [FAIL] saving for Lab group "${batch}":\n    got  ${JSON.stringify(saved)}\n    want ${JSON.stringify(want)}`); }
}

// A break inside a lab of the same Lab group is flagged before saving, whatever the tags' case.
{
  const app = loadApp(['previewBreakOverlaps']);
  const lab = { day: 'Mon', time: '10:00', end: '12:00', subject: 'DS Lab', type: 'lab', batches: ['b2'] };
  const brk = { day: 'Mon', time: '11:00', end: '11:15', subject: 'Break', type: 'off', batches: ['B2'] };
  const other = { ...brk, batches: ['B1'] };
  const got = [app.previewBreakOverlaps([lab, brk]).size, app.previewBreakOverlaps([lab, other]).size];
  if (JSON.stringify(got) === '[1,0]') passed++;
  else { failed++; console.log(`✗ [FAIL] break inside a b2 lab: flagged ${got[0]} for B2 (want 1), ${got[1]} for B1 (want 0)`); }
}

// Two different classes at one time can't both be right unless they are for different Lab
// groups, so the photo review marks both. It only marks them: nothing is removed.
{
  const row = (subject, time, end, extra = {}) => ({ day: 'Mon', time, end, subject, type: 'lecture', batches: [], ...extra });
  const app = loadApp([]);
  const marked = (rows) => app.eval('TimetableOcr.classClashes')(rows).size;
  const os = row('Operating Systems', '10:00', '11:00');
  const cases = [
    ['two classes at the same time', [os, row('Data Structures', '10:00', '11:00')], 2],
    ['two classes that partly overlap', [os, row('Data Structures', '10:30', '11:30')], 2],
    ['a class for everyone and a lab for one group', [os, row('DS Lab', '10:00', '12:00', { type: 'lab', batches: ['B1'] })], 2],
    ['a third class at another time stays unmarked', [os, row('Data Structures', '10:00', '11:00'), row('Maths III', '14:00', '15:00')], 2],
    ['labs for B1 and B2', [row('DS Lab', '10:00', '12:00', { batches: ['B1'] }), row('OS Lab', '10:00', '12:00', { batches: ['B2'] })], 0],
    ['Lab groups read only from the names', [row('DS Lab (B1)', '10:00', '12:00', { batches: undefined }), row('OS Lab (B2)', '10:00', '12:00', { batches: undefined })], 0],
    ['one class after the other', [os, row('Data Structures', '11:00', '12:00')], 0],
    ['the same time on another day', [os, row('Data Structures', '10:00', '11:00', { day: 'Tue' })], 0],
    ['the same class listed twice', [os, row('operating systems ', '10:00', '11:00')], 0],
    ['a break inside a class (it has its own message)', [os, row('Recess', '10:15', '10:30', { type: 'off' })], 0],
    ['a new row with no name yet', [os, row('', '10:00', '11:00')], 0],
  ];
  for (const [name, rows, want] of cases) {
    const before = JSON.stringify(rows);
    let got;
    try { got = marked(rows); } catch (e) { got = e.message; }
    if (got === want && JSON.stringify(rows) === before) passed++;
    else { failed++; console.log(`✗ [FAIL] ${name}: marked ${got}, want ${want}`); }
  }
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
console.log('Lab group class checks passed.');
