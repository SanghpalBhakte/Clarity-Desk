// Ordinary startup (no CD_SEMESTER_LOCAL, no demo project): restoring a backup
// that carries semester state must not silently stop syncing to the account.
// Handoff "Critical integration gap", decision D1 in INTEGRATION-PLAN.md: the semester
// path stays dormant outside the local demo, a restore works as it always has, and
// past semesters stay on this device.
import fs from 'node:fs';
import { loadApp } from '../app-loader.mjs';

const sample = JSON.parse(fs.readFileSync(new URL('./Clarity-Desk-Local-Sample.json', import.meta.url), 'utf8'));
const writes = [];
const ref = (path) => ({ path, collection: (k) => ref(`${path}/${k}`), doc: (k) => ref(`${path}/${k}`),
  set: async () => { writes.push(path); }, update: async () => { writes.push(path); }, get: async () => ({ exists: false, data: () => ({}) }) });
const fakeDb = { collection: (k) => ref(k), batch: () => ({ set: (r) => writes.push(r.path), update: (r) => writes.push(r.path), commit: async () => {} }) };
class FieldPath { constructor(...p) { this.p = p; } }
globalThis.firebase = { firestore: { FieldValue: { delete: () => null, serverTimestamp: () => 'ts', arrayUnion: (...a) => a }, FieldPath } };

const app = loadApp(['semesterLocal', 'pushLocalDataToCloud', 'restoreDeskFromBackup', 'termMeta', 'safeGetStorage', 'KEY_ATTENDANCE']);
app.eval('window.CD_SEMESTER_LOCAL = undefined');
app.eval('signinSeen = () => true; signinHeld = () => false');
globalThis.__fakeDb = fakeDb;
app.eval('db = globalThis.__fakeDb; currentUser = {uid:"A"}');

let results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' · ' + detail : ''}`); };

check('ordinary startup is not semester-local', app.semesterLocal() === false);
app.pushLocalDataToCloud('A');
await new Promise((r) => setTimeout(r, 0));
check('legacy push writes users/A before restore', writes.includes('users/A'), `writes=${writes.length}`);

writes.length = 0;
await app.restoreDeskFromBackup(structuredClone(sample));
check('backup with semester restored', !!app.termMeta());
const local = app.semesterLocal();
app.pushLocalDataToCloud('A');
await new Promise((r) => setTimeout(r, 0));
check('legacy push still writes users/A after restore', writes.includes('users/A'), `semesterLocal=${local} writes=${writes.length}`);
check('restored attendance is the backup\'s, not archived', JSON.stringify(app.safeGetStorage(app.KEY_ATTENDANCE, {})) === JSON.stringify(sample.attendance));
check('past semesters kept on this device', app.termMeta()?.history.length === sample.semester.history.length);

// A plain backup later still restores in place and keeps the past semesters.
const plain = structuredClone(sample); delete plain.semester; plain.attendance = {};
writes.length = 0;
const dropped = await app.restoreDeskFromBackup(plain);
check('plain backup restores instead of being archived', !dropped.archived && Object.keys(app.safeGetStorage(app.KEY_ATTENDANCE, {})).length === 0);
check('past semesters still kept', app.termMeta()?.history.length === sample.semester.history.length);
app.pushLocalDataToCloud('A');
await new Promise((r) => setTimeout(r, 0));
check('legacy push writes users/A after plain restore', writes.includes('users/A'), `writes=${writes.length}`);
if (results.includes(false)) process.exitCode = 1;
