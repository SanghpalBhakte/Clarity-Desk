// ==================================================================
// Clarity Desk: a Backup says which format it is, and every format restores (#673)
// ==================================================================
// ADR 0004. A Backup file carries "backupFormat" (a whole number). A file with
// no number is format 0 when something first reads it (every file before this
// change: the old-Backup check restores those). A file from a newer app restores what this app knows and
// stores nothing for the rest. Restore never refuses a file for its format.
// The number lives only in the file: no storage key holds it.
// ==================================================================
import { loadApp } from './app-loader.mjs';
import { SAMPLE_DESK } from './sample-desk.mjs';

let failed = 0, passed = 0;
const check = (name, problems) => {
  if (!problems.length) { passed++; console.log(`✓ ${name}`); return; }
  failed++; console.log(`✗ [FAIL] ${name}\n    ${problems.join('\n    ')}`);
};
const NAMES = ['exportData', 'restoreDeskFromBackup', 'DESK_DATASETS'];
const phone = (store) => {
  const a = loadApp(NAMES, { store: structuredClone(store) });
  a.eval("state.currentPage='none';renderPage=()=>{};showUndoToast=()=>{}");
  return a;
};

// The file a student downloads, caught where it would be saved.
function downloaded(a) {
  a.eval('globalThis.__file = null; downloadBackupFile = (d) => { globalThis.__file = JSON.parse(JSON.stringify(d)); }');
  a.exportData();
  return a.eval('globalThis.__file');
}

const file = downloaded(phone(SAMPLE_DESK));
check('a downloaded Backup says its format', file && Number.isInteger(file.backupFormat) && file.backupFormat >= 1
  ? [] : [`backupFormat is ${JSON.stringify(file && file.backupFormat)}`]);

const restoredKeys = (a) => Object.keys(a.store).sort();
{
  const a = phone({});
  await a.restoreDeskFromBackup(structuredClone(file));
  const stray = restoredKeys(a).filter((k) => /format/i.test(k));
  check('the format number is not stored on the phone', stray.length ? [`stored as ${stray.join(', ')}`] : []);
}

// A file from a newer app: a higher number and a dataset this app does not know.
{
  const newer = { ...structuredClone(file), backupFormat: file.backupFormat + 5, studyStreaks: { DS: 12 } };
  const a = phone({}), same = phone({});
  let error = null;
  try { await a.restoreDeskFromBackup(newer); await same.restoreDeskFromBackup(structuredClone(file)); } catch (e) { error = e; }
  check('a newer format restores', error ? [`threw "${error.message}"`] : []);
  // The same keys as restoring the file in its own format: nothing extra for the unknown dataset.
  const extra = restoredKeys(a).filter((k) => !restoredKeys(same).includes(k));
  check('nothing is stored for a dataset this app does not know', extra.length ? [`stored ${extra.join(', ')}`] : []);
  const diff = a.DESK_DATASETS.filter((r) => r.backup && JSON.stringify(r.read()) !== JSON.stringify(same.DESK_DATASETS.find((s) => s.key === r.key).read()))
    .map((r) => r.backup);
  check('the datasets this app knows come back as from a file of its own format', diff.length ? [`differ: ${diff.join(', ')}`] : []);
}

// Nothing reads the number yet. These keep the first restore that does from refusing an odd
// value: it must read one as format 0 (ADR 0004).
for (const odd of ['2', -1, 1.5, null]) {
  const a = phone({});
  let error = null;
  try { await a.restoreDeskFromBackup({ ...structuredClone(file), backupFormat: odd }); } catch (e) { error = e; }
  check(`backupFormat ${JSON.stringify(odd)} still restores`, error ? [`threw "${error.message}"`] : []);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
console.log('Backup format checks passed.');
