// ==================================================================
// Clarity Desk: attendance never moves to a key Backups leave out (#671)
// ==================================================================
// Your count is built from the attendance keys. Every one of them that holds
// a student's marks must be a DESK_DATASETS row, so Backups and the cloud copy
// carry it. cos_attendance_v2 is reserved for a later attendance store and is
// in no row yet: until it gets one, nothing may store a value in it.
//
// Three checks:
//   1. the table: each attendance key is a DESK_DATASETS row, or a device-only
//      key in tests/storage-keys.json whose reason starts with "reserved"
//   2. the code: the reserved key is only read, cleared to null, or named in
//      a list; saving a value in it (saveAttendanceV2 or a direct write) fails
//   3. the phone: marking a class, a Backup round trip and a New semester on a
//      sample desk never leave a value in it
// Once cos_attendance_v2 has its own DESK_DATASETS row, checks 2 and 3 stop
// applying to it and the reserved entry leaves storage-keys.json.
// ==================================================================
import fs from 'fs';
import { loadApp } from './app-loader.mjs';
import { SAMPLE_DESK } from './sample-desk.mjs';

let failed = 0, passed = 0;
const check = (name, problems) => {
  if (!problems.length) { passed++; console.log(`✓ ${name}`); return; }
  failed++; console.log(`✗ [FAIL] ${name}\n    ${problems.join('\n    ')}`);
};

// Every key the app names KEY_ATTENDANCE*: today cos_attendance, _baseline, _live and _v2. A new one is checked as it is added.
const ATTENDANCE_KEYS = [...fs.readFileSync('app.js', 'utf8').matchAll(/^const KEY_ATTENDANCE\w*\s*=\s*'(cos_[\w]+)'/gm)].map((m) => m[1]);
const RESERVED = 'cos_attendance_v2';
const deviceKeys = JSON.parse(fs.readFileSync('tests/storage-keys.json', 'utf8')).keys;
const probe = loadApp([]);
const datasetKeys = probe.eval('DESK_DATASETS.map(r => r.key)');

// 1. The table.
function tableProblems(rows, device) {
  return ATTENDANCE_KEYS.filter((k) => !rows.includes(k) && !/^reserved\b/i.test((device[k] || {}).why || ''))
    .map((k) => `${k} holds attendance but has no DESK_DATASETS row, so Backups leave it out`);
}
check('the attendance keys are found in app.js', ATTENDANCE_KEYS.length >= 4 && ATTENDANCE_KEYS.includes(RESERVED) ? [] : [`found ${ATTENDANCE_KEYS.join(', ')}`]);
check('every attendance key is in Backups, or reserved', tableProblems(datasetKeys, deviceKeys));
// The check itself catches a key marked live without a row.
check('a reserved key marked live without a row is caught',
  tableProblems(datasetKeys.filter((k) => k !== RESERVED), { ...deviceKeys, [RESERVED]: { why: 'attendance v2 store' } }).length ? [] : ['the table check let it through']);

const reservedHasRow = datasetKeys.includes(RESERVED);

// 2. The code: every line that names the reserved key, in every app file.
// Allowed: its constant, reads, clearing it to null, lists of keys, the unused
// save helper itself and comments. Anything else is a new use to look at.
const ALLOWED = [
  /^const KEY_ATTENDANCE_V2\s*=/,
  /safeGetStorage\(KEY_ATTENDANCE_V2\b/,
  /\[KEY_ATTENDANCE_V2\]:\s*null\b/,
  /^\.\.\.termMaps, KEY_ATTENDANCE_V2,/,
  /^function saveAttendanceV2\(store\)/,
  /^safeSetStorage\(KEY_ATTENDANCE_V2, store\);$/,
  /^\/\//,
];
const appFiles = fs.readdirSync('.').filter((f) => f.endsWith('.js') && f !== 'sw.js' && !f.startsWith('firebase-config'));
const codeProblems = [];
for (const f of appFiles) {
  fs.readFileSync(f, 'utf8').split('\n').forEach((line, i) => {
    const t = line.trim();
    if (!/KEY_ATTENDANCE_V2|cos_attendance_v2|saveAttendanceV2/.test(t)) return;
    if (ALLOWED.some((re) => re.test(t))) return;
    codeProblems.push(`${f}:${i + 1}: ${t.slice(0, 110)}`);
  });
}
check('nothing stores a value in the reserved attendance key',
  reservedHasRow ? [] : codeProblems.map((p) => `${p}\n      (give ${RESERVED} a DESK_DATASETS row first, then this check stops applying)`));

// 3. The phone: real flows on a sample desk.
if (!reservedHasRow) {
  const app = loadApp(['setAttendance', 'deskBackupSnapshot', 'restoreDeskFromBackup', 'carryClassIds', 'termStart'], { store: structuredClone(SAMPLE_DESK) });
  app.eval("state.currentPage='none';renderPage=()=>{};showUndoToast=()=>{};showSigninReviewModal=()=>{};showStaleSubjectsModal=()=>{}");
  const held = () => {
    const raw = app.store[RESERVED];
    return raw !== undefined && raw !== null && raw !== 'null' ? [`${RESERVED} now holds ${String(raw).slice(0, 80)}`] : [];
  };
  // Attendance is stored by date, then class: { '2026-11-09': { classKey: 'attended' } }.
  const marks = JSON.parse(SAMPLE_DESK.cos_attendance);
  const date = Object.keys(marks)[0];
  const classKey = Object.keys(marks[date])[0];
  const problems = [];
  const before = app.store.cos_attendance;
  app.setAttendance(date, classKey, marks[date][classKey] === 'skipped' ? 'attended' : 'skipped');
  if (app.store.cos_attendance === before) problems.push('the mark did not change (the check would prove nothing)');
  problems.push(...held());
  const backup = structuredClone(app.deskBackupSnapshot());
  const fresh = loadApp(['restoreDeskFromBackup'], { store: {} });
  fresh.eval("state.currentPage='none';renderPage=()=>{}");
  await fresh.restoreDeskFromBackup(backup);
  if (fresh.store[RESERVED] && fresh.store[RESERVED] !== 'null') problems.push(`restore left ${RESERVED} holding a value`);
  const rows = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  app.carryClassIds(rows, null);
  app.termStart(rows, 'A2');
  problems.push(...held());
  check('marking, a Backup round trip and New semester leave the reserved key empty', problems);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
console.log('Attendance key checks passed.');
