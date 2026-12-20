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
// semester switch is on for some accounts). On that path a file from before
// 22 Sep (no timetable, no attendance) restores as in the live app (#675).
// "Restore entire desk" brings a semester's records back as one set and keeps
// the desk settings a file does not hold (#679).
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
  '2026-12-20-2df5d21.json': [6, 7],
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
    let error = null;
    try { globalThis.CD_SEMESTER_LOCAL = semester; await restored.restoreDeskFromBackup(structuredClone(file)); }
    catch (e) { error = e; }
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
// On both paths the backup's tasks come in, as they always have, and on the New semester path
// nothing is added to Past semesters and the semester record stays as it was (#675).
const JULY = '2026-07-21-413d682.json';
const july = () => JSON.parse(fs.readFileSync(`${DIR}/${JULY}`, 'utf8'));
for (const [semester, batch] of [[false, 'Z9'], [true, 'Z9'], [true, undefined]]) {
  const label = `${JULY} on a phone in use (${semester ? 'New semester path' : 'live app'}, profile ${batch ? 'names a Lab group' : 'has no Lab group'})`;
  const phone = app({}, semester);
  await phone.restoreDeskFromBackup(JSON.parse(fs.readFileSync(`${DIR}/2026-12-14-f5f5f15.json`, 'utf8')));
  phone.eval("state.customTasks.push({ ...state.customTasks[0], id: 't-mine-2', title: 'My second task' }); saveCustomTasks({ all: true })");
  const before = phone.getOverallAttendance();
  const snapshot = JSON.stringify(phone.store);
  const marks = phone.store.cos_attendance;
  const term = phone.store.cos_semester;
  globalThis.CD_SEMESTER_LOCAL = semester;
  let error = null;
  phone.eval("safeSetStorage(KEY_PROFILE, { ...loadProfile(), batch: 'A2' }); safeSetStorage(KEY_USER_BATCH, '')"); // the Lab group only in the profile
  const group = phone.eval('termRecords().group');
  // A Lab group in an old profile belongs to that old semester: on the New semester path it must not replace this one's.
  const file = batch ? { ...july(), profile: { ...july().profile, batch } } : july();
  try { await phone.restoreDeskFromBackup(file); } catch (e) { error = e; }
  const after = phone.getOverallAttendance();
  const problems = [];
  if (phone.store.cos_attendance !== marks) problems.push(`marks changed to ${phone.store.cos_attendance}`);
  if (after.attended !== before.attended || after.total !== before.total) problems.push(`Your count went from ${before.attended}/${before.total} to ${after.attended}/${after.total}`);
  if (error) problems.push(`threw "${error.message}"`);
  if (semester && phone.eval('termRecords().group') !== group) problems.push(`the Lab group changed from ${group} to ${phone.eval('termRecords().group')}`);
  if (semester && phone.store.cos_semester !== term) problems.push(`the semester record changed: ${String(phone.store.cos_semester).slice(0, 120)}`);
  const tasksNow = unstamped(phone.eval('state.customTasks'));
  if (tasksNow !== unstamped(july().customTasks.map((t) => phone.eval(`sanitizeTask(${JSON.stringify(t)})`)))) problems.push(`the backup's tasks did not come in: ${tasksNow.slice(0, 100)}`);
  if (snapshot === JSON.stringify(phone.store)) problems.push('nothing was restored');
  check(`${label}: keeps the Marks, Your count and semester, and the backup's tasks come in`, problems);
}

// A Lab group set before any class or Mark is still the student's: an old Backup keeps it (New semester path).
{
  const phone = app({}, true);
  phone.eval("safeSetStorage(KEY_PROFILE, { name: 'Riya', batch: 'A2' })");
  globalThis.CD_SEMESTER_LOCAL = true;
  let error = null;
  try { await phone.restoreDeskFromBackup(july()); } catch (e) { error = e; }
  const group = phone.eval('termRecords().group');
  check(`${JULY} on a phone with only a Lab group (New semester path): keeps it`,
    [...(error ? [`threw "${error.message}"`] : []), ...(group === 'A2' ? [] : [`the Lab group is "${group}"`])]);
}

// "Restore entire desk" (New semester path) on a phone in use: the file's timetable, Lab group and
// attendance come back as one set, this phone's set is kept in Past semesters as "Before restore",
// and a desk setting the file does not hold keeps this phone's value (#679).
const FULL = '2026-12-14-f5f5f15.json';
const SETTINGS = ['aims', 'holiday', 'hiddenSubjects', 'stripLabels'];
const fresh = app({}, true);
const blank = (b) => stable(fresh.DESK_DATASETS.find((r) => r.backup === b).read());
for (const name of FILES) {
  const file = JSON.parse(fs.readFileSync(`${DIR}/${name}`, 'utf8'));
  if (!file.customTimetable && !file.attendance) continue;
  const label = `${name} with Restore entire desk on a phone in use (New semester path)`;
  const phone = app({}, true);
  await phone.restoreDeskFromBackup(JSON.parse(fs.readFileSync(`${DIR}/${FULL}`, 'utf8')));
  phone.eval("safeSetStorage(KEY_HOLIDAY, { on: true, since: '2026-12-18', until: '2027-01-02', changedAt: 1 })");
  phone.eval("safeSetStorage(KEY_STRIP_LABELS, { a: 'Mine' }); safeSetStorage(KEY_HIDDEN_SUBJECTS, ['Mine'])");
  phone.eval("saveAims({ kind: 'count', count: 12 })");
  // Delete markers: a task's is shared by every semester and stays; an ERP scan's belongs to the semester being replaced (as at a New semester).
  phone.eval("safeSetStorage(KEY_TOMBSTONES, [{ id: 't-gone', deletedAt: Date.now() }, { id: ERP_STONE + 'Mine', deletedAt: Date.now() }])");
  const rows = phone.DESK_DATASETS;
  const row = (b) => rows.find((r) => r.backup === b);
  const before = Object.fromEntries(SETTINGS.map((b) => [b, stable(row(b).read())]));
  const oldRecords = phone.eval('termRecords()');
  globalThis.CD_SEMESTER_LOCAL = true;
  let error = null;
  try { await phone.restoreDeskFromBackup(structuredClone(file), true); } catch (e) { error = e; }
  const problems = error ? [`threw "${error.message}"`] : [];
  if (!error) {
    for (const b of SETTINGS) {
      const now = stable(row(b).read());
      if (!(b in file) && now !== before[b]) problems.push(`${b} not in the file, but it changed from ${before[b].slice(0, 80)} to ${now.slice(0, 80)}`);
      // A setting the file holds as empty (holiday: null is "no break") is the file's: back to a fresh phone's value.
      if (b in file && file[b] === null && now !== blank(b)) problems.push(`${b} is null in the file, but it is ${now.slice(0, 80)}`);
    }
    const recs = phone.eval('termRecords()');
    const want = phone.eval(`termRecords(${JSON.stringify(file)})`);
    for (const k of ['customTimetable', 'attendance', 'attendanceBaseline', 'attendanceLive', 'markSubjects', 'group']) {
      if (stable(recs[k]) !== stable(want[k])) problems.push(`${k} is ${stable(recs[k]).slice(0, 80)}, the file has ${stable(want[k]).slice(0, 80)}`);
    }
    const stones = (JSON.parse(phone.store.cos_tombstones || '[]') || []).map((t) => String(t.id));
    if (!stones.includes('t-gone')) problems.push('the delete marker of a task removed on this phone is gone');
    if (stones.includes('attB|Mine')) problems.push('the delete marker of the replaced semester\u2019s ERP scan is still there');
    const term = row('semester').read();
    const kept = (term?.history || []).some((h) => h.reason === 'Before restore' && stable(h.records) === stable(oldRecords));
    if (!kept) problems.push('this phone\u2019s semester is not in Past semesters as "Before restore"');
    globalThis.CD_SEMESTER_LOCAL = true;
    const o = phone.getOverallAttendance();
    if (stable([o.attended, o.total]) !== stable(WORKED[name])) problems.push(`Your count is ${o.attended}/${o.total}, worked value ${WORKED[name].join('/')}`);
  }
  check(`${label}: one semester set, settings it lacks kept`, problems);
}

// A file that names a semester but holds no timetable and no attendance was never written by the
// app: refused on the New semester path, on an empty phone or one in use, with nothing changed.
const named = JSON.parse(fs.readFileSync(`${DIR}/2026-12-20-2df5d21.json`, 'utf8'));
for (const k of ['customTimetable', 'attendance', 'attendanceBaseline', 'attendanceLive', 'markSubjects']) delete named[k];
for (const inUse of [false, true]) {
  const phone = app({}, true);
  if (inUse) await phone.restoreDeskFromBackup(JSON.parse(fs.readFileSync(`${DIR}/${FULL}`, 'utf8')));
  const snapshot = JSON.stringify(phone.store);
  globalThis.CD_SEMESTER_LOCAL = true;
  let error = null;
  try { await phone.restoreDeskFromBackup(structuredClone(named)); } catch (e) { error = e; }
  check(`a file with a semester but no records on ${inUse ? 'a phone in use' : 'an empty phone'}: refused, nothing changed`,
    [...(error ? [] : ['it was not refused']), ...(JSON.stringify(phone.store) === snapshot ? [] : ['the phone changed'])]);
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
