// The live branch of the semester sync gate (plan G3, G4, G5): not the demo, a
// project that matches the app's config, and the account's switch on the server.
// Emulator only: project demo-clarity-live, 127.0.0.1 ports 19099/18080.
//   FIREBASE_SDK_DIR=/tmp/fbsdk/node_modules npx firebase-tools@15.35.0 emulators:exec \
//     --project demo-clarity-live --config tests/semester-migration/firebase.json \
//     "node tests/semester-migration/live-switch.mjs"
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loadApp} from '../app-loader.mjs';
import {SAMPLE_DESK} from '../sample-desk.mjs';

const sdkDir = process.env.FIREBASE_SDK_DIR;
if (!sdkDir) throw Error('Set FIREBASE_SDK_DIR to a node_modules folder holding firebase@10.8.0');
const req = createRequire(sdkDir.replace(/\/?$/, '/'));
const firebase = req('firebase/compat/app').default;
req('firebase/compat/firestore');
const {getAuth, connectAuthEmulator, signInWithCustomToken} = req('firebase/auth');
assert.equal(firebase.SDK_VERSION, '10.8.0');

const PROJECT = 'demo-clarity-live';
// A live-looking page: not the demo origin, and the demo flag off.
globalThis.location = {origin: 'https://desk.example', search: '', href: 'https://desk.example/'};
window.CD_SEMESTER_LOCAL = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, what, ms = 8000) => { for (let t = 0; t < ms; t += 50) { if (await fn()) return; await sleep(50); } throw Error('Timed out: ' + what); };
let failed = 0;
const check = (ok, msg, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}${detail ? ' · ' + detail : ''}`); };
const token = uid => { const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'); const now = Math.floor(Date.now() / 1000);
  return `${b({alg: 'none', typ: 'JWT'})}.${b({iss: 'e@demo', sub: 'e@demo', aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', iat: now, exp: now + 3600, uid})}.`; };

// The console: the emulator's admin bypass writes the switch.
const DOCS = `http://127.0.0.1:18080/v1/projects/${PROJECT}/databases/(default)/documents`;
const console_ = async (uid, on) => {
  const r = await fetch(`${DOCS}/semesterSwitch/${uid}`, {method: 'PATCH', headers: {'content-type': 'application/json', authorization: 'Bearer owner'},
    body: JSON.stringify({fields: {on: {booleanValue: on}}})});
  if (r.status !== 200) throw Error('console write failed ' + r.status);
};

const NAMES = ['startMigrationSession', 'sendSemester', 'setSemesterOffline', 'deliveryState', 'termMeta', 'termRecords',
  'loadTimetable', 'attendanceKeyFor', 'stopSemesterSession', 'migrationState', 'deskCloudCopy', 'migrationRefs',
  'readSemesterSwitch', 'applySemesterSwitch', 'semesterOff', 'rollbackMigration', 'semesterSwitchOn',
  'deskBackupSnapshot', 'restoreDeskFromBackup', 'subscribeUserCloudData'];
async function client(name, uid, store = {}, config = PROJECT) {
  const app = loadApp(NAMES, {store});
  const setAttendance = window.setAttendance;
  const notes = [];
  const fa = firebase.initializeApp({projectId: PROJECT, apiKey: 'demo-local', appId: '1:123:web:456'}, name);
  const auth = getAuth(fa._delegate); connectAuthEmulator(auth, 'http://127.0.0.1:19099', {disableWarnings: true});
  const user = (await signInWithCustomToken(auth, token(uid))).user;
  const db = fa.firestore(); db.useEmulator('127.0.0.1', 18080);
  globalThis.__u = user; app.eval('currentUser = globalThis.__u');
  globalThis.__pid = config; app.eval('{ const pid = globalThis.__pid; getFirebaseConfig = () => ({projectId: pid}); }');
  app.eval('state.currentPage = "none"');
  const marks = () => Object.values(app.termRecords()?.attendance || {}).flatMap(v => Object.keys(v)).length;
  const c = {name, app, db, notes, marks, setAttendance,
    // What a start does: read the switch, act on it, then begin the new sync if it is on.
    boot: async () => { await app.applySemesterSwitch(db, uid, await app.readSemesterSwitch(db, uid)); return app.semesterSwitchOn(uid); },
    start: () => app.startMigrationSession(db, uid, m => notes.push(m), async () => true),
    offline: async () => { await db.disableNetwork(); app.setSemesterOffline(true); },
    online: async () => { await db.enableNetwork(); app.setSemesterOffline(false); await app.sendSemester(); },
    pending: () => app.deliveryState()?.pending || null,
    base: () => app.deliveryState()?.base || null,
    key: i => app.attendanceKeyFor(app.loadTimetable()[1][i]),
    phase: () => app.migrationState(uid)?.phase,
    sw: () => JSON.parse(app.store.cos_semester_switch || 'null'),
    refs: () => app.migrationRefs(db, uid),
    get: async ref => (await ref.get({source: 'server'})).data(),
    // Let a send already under way finish before the app is deleted.
    stop: async () => { app.stopSemesterSession(); await sleep(1000); await fa.delete(); }};
  return c;
}
const copyMarks = d => Object.values(d?.attendance || {}).flatMap(v => Object.keys(v)).length;
const json = o => JSON.parse(JSON.stringify(o));
const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
const fails = async p => { try { await p; return ''; } catch (e) { return e.message; } };
globalThis.firebase = firebase;
const synced = (uid, store) => {
  const probe = loadApp(['rememberSyncBase', 'deskCloudCopy'], {store: structuredClone(SAMPLE_DESK)});
  probe.rememberSyncBase(uid, probe.deskCloudCopy());
  return {...store, cos_sync_base: probe.store.cos_sync_base};
};
const realStart = (c, uid) => { globalThis.__db = c.db; c.app.eval("db = globalThis.__db; window.__toasts=[]; const _st=showToast; showToast=(m,...r)=>{window.__toasts.push(m);}"); c.app.subscribeUserCloudData(uid); };
const tickAll = c => { for (const t of c.app.timers.filter(x => !x.repeat)) { c.app.timers.splice(c.app.timers.indexOf(t), 1); try { t.fn(); } catch { /* shows in checks */ } } };
const ttCount = c => Object.values(c.app.loadTimetable() || {}).flat().length;
// ---- L15: one device moved and cleared its timetable; a second device that never moved starts ----
{
  const uid = 'live15';
  const seen = {cos_cloud_signed_in: 'true', cos_signin_seen: JSON.stringify([uid])};
  const A = await client('l15a', uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  await A.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  check(await A.boot(), 'L15 A reads the switch');
  check(await A.start() === 'migrated', 'L15 A moves');
  A.app.eval('safeSetStorage(KEY_CUSTOM_TIMETABLE, getEmptyTimetable()); safeSetStorage(KEY_TIMETABLE_CHOICE, "clean"); syncToCloud();');
  for (let i = 0; i < 40 && A.pending(); i++) { tickAll(A); await A.app.sendSemester(); await sleep(100); }
  const act = await A.get(A.refs().active);
  check(ttCount(A) === 0 && !A.pending() && Object.values(act.copy.customTimetable).flat().length === 0, 'L15 A\'s clear reaches the new record');
  const B = await client('l15b', uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  console.log('INFO B timetable before', ttCount(B));
  realStart(B, uid);
  await until(() => { tickAll(B); return ttCount(B) === 0; }, 'B empties', 20000).catch(() => {});
  check(ttCount(B) === 0, 'L15 the second device shows the cleared timetable', `B has ${ttCount(B)} classes; phase ${B.phase()}; base ${B.base()}; notes ${JSON.stringify(B.app.eval('window.__toasts||[]'))}`);
  check(!B.app.termMeta()?.history.length, 'L15 no stray past semester on the second device');
  // A change on B reaches A.
  const mA = A.marks();
  B.app.eval('safeSetStorage(KEY_CUSTOM_TIMETABLE, {1:[{subject:"Maths",code:"M",time:"09:00",end:"10:00",type:"lecture"}]}); syncToCloud();');
  for (let i = 0; i < 40 && B.pending(); i++) { tickAll(B); await B.app.sendSemester(); await sleep(100); }
  await until(() => ttCount(A) === 1, 'A gets B\'s class', 10000).catch(() => {});
  check(ttCount(A) === 1 && A.marks() === mA, 'L15 a change on the second device reaches the first');
  await A.stop(); await B.stop();
}
// ---- L16: a device stuck by the first attempt (stray "Other device" entry) joins on its next start ----
// ---- L17: a device whose records differ from the old record is still held, never overwritten ----
for (const [label, uid, stuck, differ] of [['L16', 'live16', true, false], ['L17', 'live17', false, true], ['L18', 'live18', false, false]]) {
  const seen = {cos_cloud_signed_in: 'true', cos_signin_seen: JSON.stringify([uid])};
  const A = await client(label + 'a', uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  await A.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  await A.boot(); await A.start();
  A.app.eval('safeSetStorage(KEY_CUSTOM_TIMETABLE, getEmptyTimetable()); syncToCloud();');
  for (let i = 0; i < 40 && A.pending(); i++) { tickAll(A); await A.app.sendSemester(); await sleep(100); }
  const act = await A.get(A.refs().active);
  let store = synced(uid, {...structuredClone(SAMPLE_DESK), ...seen});
  // A copy identical to the account's (redundant) and one holding a mark found nowhere else (must stay).
  const probe = loadApp(['termRecords'], {store: structuredClone(store)});
  const same = probe.termRecords(act.copy), unique = {...same, attendance: {...same.attendance, '2026-10-01': {ONLY_HERE_0900: 'attended'}}};
  if (stuck) store.cos_semester = JSON.stringify({version: 1, id: 'ab'.repeat(16), priorSubjects: [], priorTasks: [],
    history: [{reason: 'Other device', id: 'unassigned', date: '2026-12-15', records: unique},
      {reason: 'Other device', id: act.term, date: '2026-12-15', records: same}]});
  // As on the owner's laptop: the stray record made termHeader stamp a revision of its own.
  if (stuck) store.cos_semester_revision = JSON.stringify({revision: 'cd'.repeat(16), parent: null, ancestors: [], snapshot: '{}'});
  // L17: B's timetable differs from the account's old record, and its sync base says it never synced it.
  if (differ) { const tt = JSON.parse(store.cos_custom_timetable); tt[1] = tt[1].slice(1); store = {...store, cos_custom_timetable: JSON.stringify(tt)}; }
  const B = await client(label + 'b', uid, store);
  const before = ttCount(B);
  // L17 skips the old-sync round (it would make the account copy win): the join check alone decides.
  if (label === 'L18') { await B.boot(); globalThis.__db = B.db; B.app.eval("db = globalThis.__db; window.__toasts=[]; showToast=(m)=>window.__toasts.push(m)");
    // Hold the account copy until a local edit has landed after the check.
    const real = B.app.eval('receiveSemester'); let held = [];
    globalThis.__hold = (ch, snap) => held.push([ch, snap]); B.app.eval('receiveSemester = (ch, snap) => globalThis.__hold(ch, snap)');
    await B.start(); await sleep(1500);
    B.app.eval('{ const a = safeGetStorage(KEY_ATTENDANCE, {}) || {}; a["2026-11-09"] = {X_0900: "attended"}; safeSetStorage(KEY_ATTENDANCE, a); }');
    for (const [ch, snap] of held) real(ch, snap);
    await sleep(500);
    check(ttCount(B) === before && !!JSON.parse(B.app.store.cos_attendance)['2026-11-09'], 'L18 an edit made after the check is kept, not overwritten', `${ttCount(B)} classes`);
    await A.stop(); await B.stop(); continue; }
  if (differ) { await B.boot(); globalThis.__db = B.db; B.app.eval("db = globalThis.__db; window.__toasts=[]; showToast=(m)=>window.__toasts.push(m)"); await B.start(); await sleep(3000); }
  else realStart(B, uid);
  await until(() => { tickAll(B); return ttCount(B) === 0; }, 'B empties', 15000).catch(() => {});
  if (!differ) {
    check(ttCount(B) === 0 && B.app.termMeta()?.history.length === 1 && !!B.app.termMeta()?.history[0].records.attendance['2026-10-01'] && B.app.termMeta()?.id === act.term && JSON.parse(B.app.store.cos_semester_revision || '{}').revision !== 'cd'.repeat(16),
      `${label} the stuck device joins; a redundant copy goes, a unique one stays`, `${ttCount(B)} classes, meta ${JSON.stringify(B.app.termMeta())?.slice(0,80)}, toasts ${JSON.stringify(B.app.eval("window.__toasts"))}, catchup ${B.app.eval("String(semesterCatchUp)+String([...semesterCatchUpDone])")}, chan ${B.app.eval("!!semesterChannel")}, deliv ${JSON.stringify(B.app.deliveryState())}, viewed ${B.app.eval("String(viewedTerm)")}, actTerm ${act.term}, acttt ${Object.values((await A.get(A.refs().active)).copy.customTimetable).flat().length}`);
  } else {
    check(ttCount(B) === before && ttCount(B) > 0, `${label} a device with different records keeps them (no overwrite)`, `${ttCount(B)} classes, toasts ${JSON.stringify(B.app.eval('window.__toasts'))}`);
  }
  await A.stop(); await B.stop();
}
console.log(failed ? `${failed} check(s) failed` : 'ALL PASS');
process.exit(failed ? 1 : 0);
