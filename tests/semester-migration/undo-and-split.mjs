// Semester follow-up (docs/superpowers/plans/2026-12-15-semester-followup.md):
// Undo after a new semester, "Move to Past semesters" from a start day, and a
// backup restored onto an empty desk.
import assert from 'node:assert/strict';
import { loadApp } from '../app-loader.mjs';
import { SAMPLE_DESK, DS, LAB } from '../sample-desk.mjs';

const names = ['termStart', 'termUndo', 'undoTermToast', 'attendanceKeyFor', 'loadTimetable', 'termSplit', 'termSplitPlan', 'termUnsplit', 'termSplitHTML', 'termMeta', 'termRecords',
  'carryClassIds', 'getOverallAttendance', 'deskBackupSnapshot', 'restoreDeskFromBackup'];
globalThis.CD_SEMESTER_LOCAL = true;
const make = (store = SAMPLE_DESK) => {
  const a = loadApp(names, { store: structuredClone(store) });
  a.eval("state.currentPage='none';renderPage=()=>{}");
  return a;
};
const eq = assert.deepEqual;
const read = (a, k) => JSON.parse(a.store[k] || 'null');
const percent = a => [a.getOverallAttendance().attended, a.getOverallAttendance().total];
let count = 0;
const pass = x => console.log(++count, 'PASS', x);

// A desk with one ERP scan from this semester (dated) and two older ones (no date).
const DESK = { ...SAMPLE_DESK, cos_attendance_baseline: JSON.stringify({
  ...JSON.parse(SAMPLE_DESK.cos_attendance_baseline),
  NEW: { subjectName: 'New subject', present: 3, absent: 0, leave: 0, figuresUpTo: '2026-11-10' },
}) };
const START = '2026-11-10';

// 1. Undo after a new semester.
{
  const a = make(DESK), before = structuredClone(a.store);
  const rows = { 1: [{ ...DS }, LAB], 2: [DS], 3: [], 4: [], 5: [], 6: [], 0: [] };
  a.carryClassIds(rows, null);
  const undo = a.termStart(rows, 'A2');
  eq(percent(a), [0, 0]);
  a.termUndo(undo);
  for (const k of Object.keys(before)) if (k !== 'cos_semester') eq(a.store[k], before[k], k);
  assert.ok(a.termMeta() && a.termMeta().history.length === 0, 'no Past semesters entry left');
  eq(percent(a), percent(make(DESK)));
  pass('undo after a new semester: every saved value back, count back, Past semesters empty');
}

// 1b. Undo is refused once the new semester changed (it would wipe that change).
{
  const a = make(DESK);
  a.eval("window.__notes=[];showToast=(m)=>window.__notes.push(m)");
  const rows = { 1: [{ ...DS }, LAB], 2: [DS], 3: [], 4: [], 5: [], 6: [], 0: [] };
  a.carryClassIds(rows, null);
  const undo = a.undoTermToast(a.termStart(rows, 'A2'), 'start');
  a.eval(`window.setAttendance('2026-11-10', attendanceKeyFor(loadTimetable()[2][0]), 'attended')`);
  const now = structuredClone(a.store);
  undo();
  eq(a.store.cos_attendance, now.cos_attendance);
  assert.ok(a.termMeta().history.length === 1, 'last semester stays in Past semesters');
  assert.match(a.eval('window.__notes.at(-1)'), /Can't undo/);
  pass('undo after a new semester is refused once a mark was made since; nothing lost');
  const b = make(DESK);
  b.carryClassIds(rows, null);
  const undoB = b.undoTermToast(b.termStart(rows, 'A2'), 'start');
  undoB();
  assert.ok(b.termMeta().history.length === 0, 'undone when nothing changed');
  pass('undo after a new semester still works when nothing changed');
  const c = make(DESK);
  c.eval("window.__notes=[];showToast=(m)=>window.__notes.push(m)");
  c.carryClassIds(rows, null);
  const undoC = c.undoTermToast(c.termStart(rows, 'A2'), 'start');
  const stones = [{ id: 'task-1', deletedAt: '2026-11-10T09:00:00.000Z' }];
  c.store.cos_tombstones = JSON.stringify(stones);   // a task deleted after the start
  undoC();
  eq(JSON.parse(c.store.cos_tombstones), stones);
  assert.match(c.eval('window.__notes.at(-1)'), /Can't undo/);
  pass('undo is refused after a task was deleted since, so the delete marker is kept');
}

// 2. Move to Past semesters from a start day.
{
  const a = make(DESK);
  const plan = a.termSplitPlan(START);
  eq([plan.marks, plan.scans], [Object.keys(read(a, 'cos_attendance')['2026-11-09']).length, 2]);
  pass('plan: marks before the day, undated ERP scans move; a dated scan from this semester stays');

  const timetable = a.store.cos_custom_timetable, live = a.store.cos_attendance_live;
  const entry = a.termSplit(START);
  eq(Object.keys(read(a, 'cos_attendance')), ['2026-11-10']);
  eq(Object.keys(read(a, 'cos_attendance_baseline')), ['NEW']);
  eq(Object.keys(read(a, 'cos_mark_subjects') || {}).filter(d => d < START), []);
  assert.equal(a.store.cos_custom_timetable, timetable);
  assert.equal(a.store.cos_attendance_live, live);
  eq(a.termMeta().history[0], entry);
  eq(Object.keys(entry.records.attendance), ['2026-11-09']);
  eq(entry.records.attendanceLive, {});
  pass('split: older marks and scans in one Past semesters entry; timetable, manual adjustments and this semester stay');

  // A mark made after the move survives Undo.
  const att = read(a, 'cos_attendance'); att['2026-11-10'].LATE = 'attended';
  a.store.cos_attendance = JSON.stringify(att);
  a.termUnsplit(entry);
  const back = read(a, 'cos_attendance'), orig = JSON.parse(DESK.cos_attendance);
  eq(back['2026-11-09'], orig['2026-11-09']);
  eq(back['2026-11-10'], { ...orig['2026-11-10'], LATE: 'attended' });
  eq(read(a, 'cos_attendance_baseline'), JSON.parse(DESK.cos_attendance_baseline));
  eq(read(a, 'cos_mark_subjects'), JSON.parse(DESK.cos_mark_subjects));
  assert.equal(a.termMeta().history.length, 0);
  pass('undo of a split: everything back, and a mark made since is kept');

  assert.throws(() => a.termUnsplit(entry));
  pass('the same undo twice is refused');
}
{
  const dated = { ...DESK, cos_attendance_baseline: JSON.stringify({ NEW: JSON.parse(DESK.cos_attendance_baseline).NEW }) };
  const a = make(dated), before = structuredClone(a.store);
  assert.equal(a.termSplit('2026-01-01'), null);
  eq(a.store, before);
  pass('nothing older than the day: nothing changes');
}

// 3. The Settings line: pre-filled with the day after the newest unmatched mark.
{
  const a = make(DESK);
  assert.match(a.termSplitHTML([{ date: '2026-10-30' }, { date: '2026-11-02' }]), /value="2026-11-03"/);
  pass('start day pre-filled with the day after the newest old mark');
}

// 4. A backup from before the semester flow, restored onto an empty desk.
{
  const backup = structuredClone(make(SAMPLE_DESK).deskBackupSnapshot());
  assert.ok(!backup.semester, 'a v346-style backup has no semester');
  const empty = make({});
  const result = await empty.restoreDeskFromBackup(backup);
  assert.ok(!result.archived, 'not filed in Past semesters');
  eq(percent(empty), percent(make(SAMPLE_DESK)));
  assert.equal(empty.termMeta()?.history.length || 0, 0);
  pass('empty desk: an old backup becomes the desk, nothing in Past semesters, no question');

  const busy = make(SAMPLE_DESK), was = percent(busy);
  assert.ok((await busy.restoreDeskFromBackup(backup)).archived);
  eq(percent(busy), was);
  pass('desk with marks: unchanged, the backup still goes to Past semesters first');
}
console.log('DONE', count);
