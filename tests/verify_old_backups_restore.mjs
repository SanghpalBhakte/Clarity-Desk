// ==================================================================
// Clarity Desk: every old Backup still restores (#672)
// ==================================================================
// tests/fixtures/backups holds one Backup file for every set of fields the
// app has ever written (README.md there says which commit each came from).
// For a student who is not signed in, a Backup is the only copy of their desk
// outside this phone, so each file must restore on an empty phone:
//   - without an error
//   - with every Mark back exactly as written (ADR 0001: old keys are kept)
//   - with each dataset the same as on a phone that already had those values
//     stored (the same read through DESK_DATASETS on both)
//   - with Your count the same as that phone's, and, for the files that carry
//     no ERP scan, the worked value: 2 of 3 classes attended
// Both restore paths run: the live app, and the New semester path (the
// semester switch is on for some accounts). On that path the files from before
// 22 Sep are refused, as they always have been: #675 decides what they should do.
// ==================================================================
import fs from 'fs';
import { loadApp } from './app-loader.mjs';

const DIR = 'tests/fixtures/backups';
const FILES = fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
// Your count worked out by hand for each file (README.md shows the sums): the newest ERP scan plus
// the Marks after its Figures up to day (the scan's own date when it has none).
const WORKED = {
  '2026-07-21-413d682.json': [0, 0], '2026-07-30-fbed304.json': [0, 0], '2026-08-08-2834ee4.json': [0, 0], '2026-09-17-315ae86.json': [0, 0],
  '2026-09-22-2aa12a1.json': [2, 3], '2026-10-20-80d7756.json': [2, 3],
  '2026-10-23-2fe9c67.json': [20, 25], '2026-10-31-49e7227.json': [20, 25], '2026-11-05-590b871.json': [20, 25],
  '2026-11-20-4a868ef.json': [20, 25], '2026-12-05-4f2628d.json': [20, 25], '2026-12-14-f5f5f15.json': [20, 25],
  '2026-12-20-c26ed35.json': [6, 7],
};
const NAMES = ['DESK_DATASETS', 'restoreDeskFromBackup', 'getOverallAttendance'];
const stable = (v, drop = []) => String(JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.entries(x).filter(([key]) => !drop.includes(key)).sort()) : x)));
// The stamp the app adds when it saves a task (updatedAt) is not part of what came back.
const unstamped = (v) => stable(v, ['updatedAt']);

let failed = 0, passed = 0;
const check = (name, problems) => {
  if (!problems.length) { passed++; return; }
  failed++; console.log(`✗ [FAIL] ${name}\n    ${problems.join('\n    ')}`);
};

function app(store, semester) {
  globalThis.CD_SEMESTER_LOCAL = semester;
  const a = loadApp(NAMES, { store });
  a.eval("state.currentPage='none';renderPage=()=>{};showUndoToast=()=>{};showSigninReviewModal=()=>{};showStaleSubjectsModal=()=>{}");
  return a;
}

// The phone that already had the file's values stored, one key per row.
function storedPhone(file, rows, semester) {
  const store = {};
  for (const r of rows) {
    if (!r.backup || !(r.backup in file) || file[r.backup] === undefined) continue;
    const v = file[r.backup];
    store[r.key] = typeof v === 'string' ? v : JSON.stringify(v);
  }
  const a = app(store, semester);
  a.eval('initTheme()'); // as on every start: an old Theme name moves to its current one
  return a;
}

for (const name of FILES) {
  const file = JSON.parse(fs.readFileSync(`${DIR}/${name}`, 'utf8'));
  for (const semester of [false, true]) {
    const label = `${name} (${semester ? 'New semester path' : 'live app'})`;
    const restored = app({}, semester);
    const untouched = JSON.stringify(restored.store);
    let error = null;
    try { globalThis.CD_SEMESTER_LOCAL = semester; await restored.restoreDeskFromBackup(structuredClone(file)); }
    catch (e) { error = e; }
    // On the New semester path a file with no timetable and no attendance (before 22 Sep) is
    // refused, empty phone or not, and nothing changes: "Restore entire desk" would blank what
    // it does not carry. What it should do instead is open in #675.
    if (semester && !file.customTimetable && !file.attendance && !file.attendanceBaseline && !file.attendanceLive) {
      check(`${label}: refused until #675 is decided, nothing changed`,
        [...(error ? [] : ['it was restored']), ...(JSON.stringify(restored.store) === untouched ? [] : ['the phone changed'])]);
      continue;
    }
    check(`${label}: restores without an error`, error ? [`threw "${error.message}"`] : []);
    if (error) continue;

    const rows = restored.DESK_DATASETS;
    const stored = storedPhone(file, rows, semester);
    const storedRows = new Map(stored.DESK_DATASETS.map((r) => [r.key, r]));

    const marks = [];
    if (file.attendance) {
      const back = JSON.parse(restored.store.cos_attendance || 'null');
      if (stable(back) !== stable(file.attendance)) marks.push(`marks came back as ${JSON.stringify(back)}`);
    }
    check(`${label}: every Mark is back exactly as written`, marks);

    globalThis.CD_SEMESTER_LOCAL = semester;
    // A file with no semester ("semester": null) may start this phone's first one on the New
    // semester path. That record is new, not restored: it must hold no Past semesters.
    if (file.semester && file.semester.history && file.semester.history.length) {
      const back = rows.find((r) => r.backup === 'semester').read();
      const ids = (h) => (h || []).map((x) => `${x.id}:${stable(x.records && x.records.attendance)}`).sort().join('|');
      check(`${label}: Past semesters come back`, back && ids(back.history) === ids(file.semester.history) ? [] : [`got ${JSON.stringify(back && back.history).slice(0, 120)}`]);
    }
    const freshTerm = file.semester === null;
    if (freshTerm) {
      const term = rows.find((r) => r.backup === 'semester').read();
      check(`${label}: no Past semesters are made up`, term && term.history && term.history.length ? [`history: ${JSON.stringify(term.history).slice(0, 120)}`] : []);
    }
    const same = rows.filter((r) => r.backup && file[r.backup] !== undefined && !(freshTerm && r.backup === 'semester'))
      .filter((r) => unstamped(r.read()) !== unstamped(storedRows.get(r.key).read()))
      .map((r) => `${r.backup}: restored ${unstamped(r.read()).slice(0, 100)}, stored phone ${unstamped(storedRows.get(r.key).read()).slice(0, 100)}`);
    check(`${label}: each dataset matches a phone that had it stored`, same);

    const count = (a) => { globalThis.CD_SEMESTER_LOCAL = semester; const o = a.getOverallAttendance(); return [o.attended, o.total]; };
    const got = count(restored), want = count(stored);
    const problems = stable(got) !== stable(want) ? [`restored ${got.join('/')}, stored phone ${want.join('/')}`] : [];
    if (!WORKED[name]) problems.push('no worked value for this file: add it to WORKED and README.md');
    else if (stable(got) !== stable(WORKED[name])) problems.push(`worked value is ${WORKED[name].join('/')}, got ${got.join('/')}`);
    check(`${label}: Your count is right`, problems);
  }
}
// A Backup from before timetables and attendance were in it, restored on a phone already in use
// (Marks and tasks of its own). The Marks and Your count never change.
//   live app: the backup's tasks come in, as they always have
//   New semester path: refused, and nothing changes (#675)
const JULY = '2026-07-21-413d682.json';
const july = () => JSON.parse(fs.readFileSync(`${DIR}/${JULY}`, 'utf8'));
for (const semester of [false, true]) {
  const label = `${JULY} on a phone in use (${semester ? 'New semester path' : 'live app'})`;
  const phone = app({}, semester);
  await phone.restoreDeskFromBackup(JSON.parse(fs.readFileSync(`${DIR}/2026-12-14-f5f5f15.json`, 'utf8')));
  phone.eval("state.customTasks.push({ ...state.customTasks[0], id: 't-mine-2', title: 'My second task' }); saveCustomTasks({ all: true })");
  const before = phone.getOverallAttendance();
  const snapshot = JSON.stringify(phone.store);
  const marks = phone.store.cos_attendance;
  globalThis.CD_SEMESTER_LOCAL = semester;
  let error = null;
  try { await phone.restoreDeskFromBackup(july()); } catch (e) { error = e; }
  const after = phone.getOverallAttendance();
  const problems = [];
  if (phone.store.cos_attendance !== marks) problems.push(`marks changed to ${phone.store.cos_attendance}`);
  if (after.attended !== before.attended || after.total !== before.total) problems.push(`Your count went from ${before.attended}/${before.total} to ${after.attended}/${after.total}`);
  if (semester) {
    if (!error) problems.push('it was not refused');
    if (JSON.stringify(phone.store) !== snapshot) problems.push('the phone changed');
  } else {
    if (error) problems.push(`threw "${error.message}"`);
    const tasksNow = unstamped(phone.eval('state.customTasks'));
    if (tasksNow !== unstamped(july().customTasks.map((t) => phone.eval(`sanitizeTask(${JSON.stringify(t)})`)))) problems.push(`the backup's tasks did not come in: ${tasksNow.slice(0, 100)}`);
  }
  check(`${label}: keeps the Marks and Your count${semester ? ', and is refused with nothing changed' : ''}`, problems);
}

// A file that is no Backup at all is refused on the New semester path, on an empty phone or one in use.
for (const inUse of [false, true]) {
  const phone = app({}, true);
  if (inUse) await phone.restoreDeskFromBackup(JSON.parse(fs.readFileSync(`${DIR}/2026-12-14-f5f5f15.json`, 'utf8')));
  const snapshot = JSON.stringify(phone.store);
  globalThis.CD_SEMESTER_LOCAL = true;
  let error = null;
  try { await phone.restoreDeskFromBackup({ hello: 'world' }); } catch (e) { error = e; }
  check(`{"hello":"world"} on ${inUse ? 'a phone in use' : 'an empty phone'} (New semester path): refused, nothing changed`,
    [...(error ? [] : ['it was not refused']), ...(JSON.stringify(phone.store) === snapshot ? [] : ['the phone changed'])]);
}
globalThis.CD_SEMESTER_LOCAL = false;

console.log(`\n${FILES.length} Backup files, ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
console.log('Old Backup checks passed.');
