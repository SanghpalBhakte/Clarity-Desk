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
  'deskBackupSnapshot', 'restoreDeskFromBackup', 'subscribeUserCloudData', 'termStart', 'carryClassIds', 'termPick'];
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

// ---- L1: no switch on the server: nothing changes, the new sync stays closed ----
{
  const uid = 'live1';
  const A = await client('l1a', uid, structuredClone(SAMPLE_DESK));
  await A.db.collection('users').doc(uid).set(json(legacy));
  const before = structuredClone(A.app.store);
  check(await A.boot() === false, 'L1 no switch reads as off');
  assert.deepEqual(A.app.store, before);
  check(true, 'L1 reading the switch writes nothing on the phone');
  check(/Sync paused/.test(await fails(A.start())), 'L1 the new sync refuses to start');
  check(!(await A.get(A.refs().active)), 'L1 nothing written to the new record');
  await A.stop();
}

// ---- L2-L4: switch on, move, mark; switch off (write-back); switch on again (reactivate) ----
{
  const uid = 'live2';
  const A = await client('l2a', uid), B = await client('l2b', uid);
  await A.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  check(await A.boot() && await B.boot(), 'L2 both phones read the switch as on');
  const wrong = await client('l2w', uid, {}, 'campusos-83365');
  await wrong.boot();
  check(/Sync paused/.test(await fails(wrong.start())), 'L2 a client for another project is refused even with the switch on');
  await wrong.stop();
  check(await A.start() === 'migrated', 'L2 A moves the desk');
  const r = await B.start();
  check(['active', 'migrated'].includes(r), 'L2 B joins', r);
  await until(() => B.base() && B.base() === A.base(), 'B on the same copy');
  const backup0 = await A.get(A.refs().backup);
  const m0 = A.marks();
  A.setAttendance('2026-11-02', A.key(0), 'attended');
  await A.app.sendSemester();
  await until(async () => !A.pending(), 'A sends');
  await until(() => B.marks() === m0 + 1, 'B receives A\'s mark');
  check(true, 'L2 a mark syncs through the live gate');

  // L3: the console turns the switch off; A starts again.
  await console_(uid, false);
  A.app.stopSemesterSession();
  check(await A.boot() === false, 'L3 A reads the switch as off');
  const root = await A.get(A.refs().root), active = await A.get(A.refs().active);
  check(active?.retired === true, 'L3 the new record is retired');
  check(copyMarks(root) === m0 + 1 && root.semesterHead?.id === A.app.termMeta().id, 'L3 the old record gets every mark', `${copyMarks(root)} marks`);
  check(JSON.stringify(await A.get(A.refs().backup)) === JSON.stringify(backup0), 'L3 the original backup is untouched');
  check(A.phase() === 'off' && A.sw()?.on === false && !A.app.deliveryState(), 'L3 A is back on the old sync');
  await until(() => B.notes.some(n => n.startsWith('Sync settings changed')), 'B follows');
  check(B.notes.includes('Sync settings changed · your marks are kept') && B.phase() === 'off' && B.marks() === m0 + 1,
    'L3 B follows without a question and keeps its marks', B.notes.slice(-1)[0]);

  // L4: the switch goes on again; A starts again.
  await console_(uid, true);
  check(await A.boot(), 'L4 A reads the switch as on again');
  check(await A.start() === 'active', 'L4 A picks the semester up from the old record');
  const again = await A.get(A.refs().active);
  check(!again.retired && again.token !== active.token && copyMarks(again.copy) === m0 + 1, 'L4 the new record is live with every mark');
  check(JSON.stringify(await A.get(A.refs().backup)) === JSON.stringify(backup0), 'L4 the original backup is still the first one');
  B.app.stopSemesterSession();
  await B.boot();
  const rb = await B.start();
  check(rb === 'active', 'L4 B joins again without a question', rb);
  await until(() => B.base() === again.token || B.base() === A.base(), 'B on the copy');
  B.setAttendance('2026-11-02', B.key(1), 'attended');
  await B.app.sendSemester();
  await until(async () => !B.pending(), 'B sends');
  await until(() => A.marks() === m0 + 2, 'A receives B\'s mark');
  check(true, 'L4 marks sync again in both directions');
  await A.stop(); await B.stop();
}

// ---- L5: Undo, then off and on again ----
{
  const uid = 'live5';
  const A = await client('l5a', uid);
  await A.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  await A.boot();
  check(await A.start() === 'migrated', 'L5 A moves the desk');
  const backup0 = await A.get(A.refs().backup);
  check(await A.app.rollbackMigration(A.db, uid) === 'paused', 'L5 Undo works');
  check(A.sw()?.undone === true && !A.app.semesterSwitchOn(uid), 'L5 after Undo the phone counts as switched off');
  check(await A.boot() === false && /Sync paused|paused/.test(await fails(A.start())), 'L5 the switch still on does not restart the new sync');
  await console_(uid, false);
  await A.boot();
  const root = await A.get(A.refs().root), active = await A.get(A.refs().active);
  check(active?.retired === true, 'L5 switching off retires the move nobody built on');
  check(JSON.stringify(root) === JSON.stringify(json(legacy)), 'L5 the old record is unchanged');
  await console_(uid, true);
  check(await A.boot(), 'L5 off and on again clears Undo');
  const r = await A.start();
  check(r === 'migrated', 'L5 A moves again', r);
  const now = await A.get(A.refs().active);
  check(!now.retired && JSON.stringify(await A.get(A.refs().backup)) === JSON.stringify(backup0), 'L5 a new live record, the first backup kept');
  await A.stop();
}

// ---- L6: a phone with an unsent mark when the switch goes off ----
{
  const uid = 'live6';
  const A = await client('l6a', uid), B = await client('l6b', uid);
  await A.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  await A.boot(); await B.boot();
  check(await A.start() === 'migrated', 'L6 A moves the desk');
  await B.start();
  await until(() => B.base() && B.base() === A.base(), 'B on the same copy');
  const m0 = B.marks();
  await B.offline();
  B.setAttendance('2026-11-02', B.key(1), 'attended');
  check(!!B.pending(), 'L6 B holds an unsent mark');
  await console_(uid, false);
  A.app.stopSemesterSession();
  await A.boot();
  check((await A.get(A.refs().active))?.retired === true, 'L6 A switches off and retires the record');
  await B.db.enableNetwork(); B.app.setSemesterOffline(false); await B.app.sendSemester().catch(() => {});
  await until(() => B.notes.some(n => n.startsWith('Sync settings changed')), 'B notices', 10000);
  check(B.notes.includes('Sync settings changed · choose which copy to keep'), 'L6 B asks which copy to keep', B.notes.slice(-1)[0]);
  check(B.marks() === m0 + 1 && B.phase() === 'off' && B.sw()?.on === false, 'L6 B keeps its unsent mark on the phone');
  check(copyMarks(await A.get(A.refs().root)) === m0, 'L6 B did not overwrite the old record');
  check(B.app.eval(`signinSeen('${uid}')`) === false, 'L6 the sign-in question is armed for B');
  await A.stop(); await B.stop();
}

// ---- L7 (scenario 12): a backup file restored with the switch on ----
{
  const uid = 'live7';
  const A = await client('l7a', uid), B = await client('l7b', uid);
  await A.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  await A.boot(); await B.boot();
  check(await A.start() === 'migrated', 'L7 A moves the desk');
  await B.start();
  await until(() => B.base() && B.base() === A.base(), 'B on the same copy');
  const file = json(A.app.deskBackupSnapshot());
  A.setAttendance('2026-11-04', A.key(0), 'attended');
  await A.app.sendSemester();
  await until(() => !A.pending(), 'A sends a mark made after the backup');
  const m1 = A.marks();
  let result = null;
  const err = await fails(A.app.restoreDeskFromBackup(file).then(r => { result = r; }));
  check(!err, 'L7 the restore finishes', err);
  const past = A.app.termMeta()?.history || [];
  check(result?.archived === true && past.some(h => h.label === 'Imported backup' || JSON.stringify(h).includes('Imported backup')),
    'L7 the backup is kept as a past semester, as in the test setup', `archived ${result?.archived}, history ${past.length}`);
  check(A.marks() === m1 && !!A.app.termRecords().attendance['2026-11-04'], 'L7 the current marks stay as they are');
  await A.app.sendSemester().catch(() => {});
  await sleep(1500);
  const server = await A.get(A.refs().active);
  check(copyMarks(server?.copy) === A.marks() && !A.pending(), 'L7 sync carries on after the restore', `server ${copyMarks(server?.copy)}, phone ${A.marks()}`);
  await until(() => B.marks() === A.marks(), 'B on the same marks', 8000).catch(() => {});
  check(B.marks() === A.marks(), 'L7 the other phone stays on the same marks', `B ${B.marks()}`);
  check(copyMarks(await A.get(A.refs().root)) === copyMarks(legacy), 'L7 the old record is untouched by the restore');
  await A.stop(); await B.stop();
}

// ---- L8: the switch for everyone (semesterSwitch/all) ----
{
  const uid = 'live8';
  const A = await client('l8a', uid), B = await client('l8b', uid);
  await A.db.collection('users').doc(uid).set(json(legacy));
  check(await A.boot() === false, 'L8 no switch anywhere reads as off');
  await console_('all', true);
  check(await A.boot() && await B.boot(), 'L8 the switch for everyone turns both phones on');
  check(await A.start() === 'migrated', 'L8 A moves the desk');
  const r = await B.start();
  check(['active', 'migrated'].includes(r), 'L8 B joins', r);
  await until(() => B.base() && B.base() === A.base(), 'B on the same copy');
  const m0 = B.marks();
  A.setAttendance('2026-11-02', A.key(0), 'attended');
  await A.app.sendSemester();
  await until(() => B.marks() === m0 + 1, 'B gets the mark');
  check(true, 'L8 a mark syncs between the two phones');
  await console_(uid, false);
  A.app.stopSemesterSession();
  check(await A.boot() === false, "L8 the account's own switch off wins over the switch for everyone");
  const root = await A.get(A.refs().root);
  check(copyMarks(root) === m0 + 1 && A.phase() === 'off', 'L8 A is back on the old sync with every mark', `${copyMarks(root)} marks`);
  await console_('all', false);
  await A.stop(); await B.stop();
}

// ---- L9, L10: a phone whose desk differs from the account when its switch turns on ----
// The app's own start (subscribeUserCloudData): one round of the old sync first,
// which merges and sends, then the move once the two match. Never stuck in review.
globalThis.firebase = firebase;
const withMark = (store, day) => {
  const probe = loadApp(['loadTimetable', 'attendanceKeyFor'], {store: structuredClone(store)});
  const att = JSON.parse(store.cos_attendance || '{}');
  att[day] = {...(att[day] || {}), [probe.attendanceKeyFor(probe.loadTimetable()[1][0])]: 'attended'};
  return {...structuredClone(store), cos_attendance: JSON.stringify(att)};
};
// What a phone that last synced with the account at SAMPLE_DESK keeps (cos_sync_base).
const synced = (uid, store) => {
  const probe = loadApp(['rememberSyncBase', 'deskCloudCopy'], {store: structuredClone(SAMPLE_DESK)});
  probe.rememberSyncBase(uid, probe.deskCloudCopy());
  return {...store, cos_sync_base: probe.store.cos_sync_base};
};
const realStart = (c, uid) => { globalThis.__db = c.db; c.app.eval('db = globalThis.__db'); c.app.subscribeUserCloudData(uid); };
async function differs(label, uid, store, switchDoc, account = legacy) {
  const A = await client(label.toLowerCase() + 'a', uid, store);
  await A.db.collection('users').doc(uid).set(json(account));
  await console_(switchDoc, true);
  realStart(A, uid);
  // The test page's timers are fake: run the ones that are due (the old sync's 2.5 s send).
  const tick = () => { for (const t of A.app.timers.filter(x => !x.repeat)) { A.app.timers.splice(A.app.timers.indexOf(t), 1); try { t.fn(); } catch { /* a timer's own failure shows in the checks */ } } };
  await until(() => { tick(); return A.phase() === 'complete'; }, `${label} moves`, 30000).catch(() => {});
  check(A.phase() === 'complete', `${label} the phone moves after one round of the old sync`, `phase ${A.phase()}`);
  check(!A.app.eval('document.querySelector("dialog")'), `${label} no "Check your semester" question`);
  const active = await A.get(A.refs().active), root = await A.get(A.refs().root);
  const want = copyMarks(legacy) + 1;
  check(copyMarks(active?.copy) === want && A.marks() === want, `${label} the newest mark (this phone's or the account's) is in the moved desk`,
    `server ${copyMarks(active?.copy)}, phone ${A.marks()}, account had ${copyMarks(legacy)}`);
  check(copyMarks(root) === want, `${label} the old record got it too, for older app versions`, `${copyMarks(root)} marks`);
  if (switchDoc === 'all') await console_('all', false);
  await A.stop();
}
// L9: an app update arrives while a mark the older version made is still unsent.
await differs('L9', 'live9', {...withMark(SAMPLE_DESK, '2026-11-03'), cos_cloud_signed_in: 'true',
  cos_sync_waiting: JSON.stringify({uid: 'live9'}), cos_signin_seen: JSON.stringify(['live9'])}, 'live9');
// L11: a phone that is behind: the account has a newer mark from another phone.
{
  const newer = loadApp(['deskCloudCopy'], {store: withMark(SAMPLE_DESK, '2026-11-05')}).deskCloudCopy();
  await differs('L11', 'live11', synced('live11', {...structuredClone(SAMPLE_DESK), cos_cloud_signed_in: 'true', cos_signin_seen: JSON.stringify(['live11'])}), 'live11', newer);
}
// L10: a phone signed out for months, with marks made meanwhile, signs in after the switch for everyone is on.
await differs('L10', 'live10', synced('live10', {...withMark(SAMPLE_DESK, '2026-11-04'), cos_cloud_signed_in: 'false',
  cos_signin_seen: JSON.stringify(['live10'])}), 'all');

// ---- L12: switch off (the old sync only): marks made while signed out survive signing back in ----
{
  const uid = 'live12';
  const signedOut = loadApp(['setAttendance', 'rememberSyncBase', 'deskCloudCopy', 'attendanceKeyFor', 'loadTimetable'],
    {store: {...structuredClone(SAMPLE_DESK), cos_cloud_signed_in: 'false', cos_signin_seen: JSON.stringify([uid])}});
  signedOut.eval("state.currentPage='none';renderPage=()=>{};currentUser=null");
  signedOut.rememberSyncBase(uid, signedOut.deskCloudCopy());
  signedOut.eval(`window.setAttendance('2026-11-04', attendanceKeyFor(loadTimetable()[1][0]), 'attended')`);
  const A = await client('l12a', uid, structuredClone(signedOut.store));
  await A.db.collection('users').doc(uid).set(json(legacy));
  realStart(A, uid);
  const tick = () => { for (const t of A.app.timers.filter(x => !x.repeat)) { A.app.timers.splice(A.app.timers.indexOf(t), 1); try { t.fn(); } catch { /* shows in the checks */ } } };
  const want = copyMarks(legacy) + 1;
  await until(async () => { tick(); return copyMarks(await A.get(A.refs().root)) === want; }, 'L12 the account gets the mark', 20000).catch(() => {});
  check(A.marks() === want, 'L12 the phone keeps the mark made while signed out', `phone ${A.marks()}`);
  check(copyMarks(await A.get(A.refs().root)) === want, 'L12 the account gets it', `${copyMarks(await A.get(A.refs().root))} marks`);
  check(!A.phase(), 'L12 no switch: the phone stays on the old sync');
  A.app.eval('cloudUnsubscribe && cloudUnsubscribe()');
  await A.stop();
}

// ---- L13: switch off (old sync): old marks removed on another phone, this phone signed out with a new mark ----
// Records what the old sync does: the removed marks come back (they never count; the phone that
// removed them keeps them out of Settings). The semester sync keeps them removed (two-clients S10).
{
  const uid = 'live13';
  const OLD = {'2026-10-27': {PHY_0900: 'attended', CHEM_1100: 'skipped'}};
  const withOld = {...structuredClone(SAMPLE_DESK), cos_attendance: JSON.stringify({...JSON.parse(SAMPLE_DESK.cos_attendance || '{}'), ...OLD})};
  const B0 = loadApp(['setAttendance', 'rememberSyncBase', 'rememberSyncedAttendance', 'deskCloudCopy', 'attendanceKeyFor', 'loadTimetable'],
    {store: {...withOld, cos_cloud_signed_in: 'false', cos_signin_seen: JSON.stringify([uid])}});
  B0.eval("state.currentPage='none';renderPage=()=>{};currentUser=null");
  const synced = B0.deskCloudCopy();
  B0.rememberSyncBase(uid, synced);
  B0.rememberSyncedAttendance(synced);
  B0.eval(`window.setAttendance('2026-11-04', attendanceKeyFor(loadTimetable()[1][0]), 'attended')`);
  const B = await client('l13b', uid, structuredClone(B0.store));
  const removed = json(synced); delete removed.attendance['2026-10-27'];
  await B.db.collection('users').doc(uid).set(removed); // as phone A left it after Remove
  realStart(B, uid);
  const tick = () => { for (const t of B.app.timers.filter(x => !x.repeat)) { B.app.timers.splice(B.app.timers.indexOf(t), 1); try { t.fn(); } catch { /* shows in the checks */ } } };
  await until(async () => { tick(); return !!(await B.get(B.refs().root))?.attendance?.['2026-11-04']; }, 'L13 the account gets the new mark', 20000).catch(() => {});
  const root = await B.get(B.refs().root);
  for (let i = 0; i < 5; i++) { tick(); await new Promise(r => setTimeout(r, 200)); }
  const end = await B.get(B.refs().root);
  check(!!root?.attendance?.['2026-11-04'], 'L13 B\'s new mark reaches the account');
  console.log(`INFO L13 old sync: removed old marks on the account after B signs in: ${JSON.stringify(end?.attendance?.['2026-10-27'] || null)}`);
  B.app.eval('cloudUnsubscribe && cloudUnsubscribe()');
  await B.stop();
}

// ---- L14: a change waiting for account A, but the phone last synced with B: preserve both copies. L14b: consistent owner recovers ----
{
  const uid = 'live14';
  const P = loadApp(['setAttendance', 'rememberSyncBase', 'deskCloudCopy', 'attendanceKeyFor', 'loadTimetable'],
    {store: {...structuredClone(SAMPLE_DESK), cos_cloud_signed_in: 'false', cos_signin_seen: JSON.stringify([uid, 'other14'])}});
  P.eval("state.currentPage='none';renderPage=()=>{};currentUser=null");
  P.rememberSyncBase(uid, P.deskCloudCopy());
  P.eval(`window.setAttendance('2026-11-04', attendanceKeyFor(loadTimetable()[1][0]), 'attended')`); // waits for A
  const sameOwner = structuredClone(P.store);
  P.rememberSyncBase('other14', P.deskCloudCopy()); // then synced as B
  const A = await client('l14a', uid, structuredClone(P.store));
  await A.db.collection('users').doc(uid).set(json(legacy));
  realStart(A, uid);
  const tick = () => { for (const t of A.app.timers.filter(x => !x.repeat)) { A.app.timers.splice(A.app.timers.indexOf(t), 1); try { t.fn(); } catch { /* shows in the checks */ } } };
  check(A.app.eval('accountPaused') && !A.app.eval('cloudUnsubscribe'), 'L14 ownership conflict pauses before listening');
  for (let i = 0; i < 5; i++) { tick(); await new Promise(r => setTimeout(r, 200)); }
  check(copyMarks(await A.get(A.refs().root)) === copyMarks(legacy), 'L14 account A is not overwritten with the phone\'s desk', `${copyMarks(await A.get(A.refs().root))} marks`);
  check(A.app.store.cos_attendance === P.store.cos_attendance && A.app.store.cos_sync_base === P.store.cos_sync_base &&
    A.app.store.cos_sync_waiting === P.store.cos_sync_waiting, 'L14 device keeps its marks and both ownership records');
  await A.stop();

  const B = await client('l14b', uid, sameOwner);
  realStart(B, uid);
  await until(() => {
    for (const t of B.app.timers.filter(x => !x.repeat)) { B.app.timers.splice(B.app.timers.indexOf(t), 1); t.fn(); }
    return !B.app.store.cos_sync_waiting;
  }, 'L14b same-owner recovery', 15000);
  check(!!(await B.get(B.refs().root))?.attendance?.['2026-11-04'], 'L14b same owner sends the waiting mark');
  B.app.eval('cloudUnsubscribe && cloudUnsubscribe()');
  await B.stop();
}

// ---- L19 to L22: when two devices disagree (the owner's case, 2026-12-16) ----
// A phone moved the desk and started a new semester (new timetable, attendance
// reset). A laptop still on last semester starts the app.
const subjectsOf = r => [...new Set(Object.values(r?.customTimetable || {}).flat().map(c => c.subject))].sort().join(',');
const ticker = c => () => { for (const t of c.app.timers.filter(x => !x.repeat)) { c.app.timers.splice(c.app.timers.indexOf(t), 1); try { t.fn(); } catch { /* shows in the checks */ } } };
const sendAll = async c => { for (let i = 0; i < 40 && c.pending(); i++) { ticker(c)(); await c.app.sendSemester(); await sleep(100); } };
async function phoneOnNewSemester(uid) {
  const seen = {cos_cloud_signed_in: 'true', cos_signin_seen: JSON.stringify([uid])};
  const P = await client(uid + 'p', uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  await P.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  await P.boot();
  check(await P.start() === 'migrated', uid + ' the phone moves');
  const rows = {1: [{subject: 'Compiler Design', code: 'CD', time: '09:00', end: '10:00', type: 'lecture'}], 2: [], 3: [], 4: [], 5: [], 6: [], 0: []};
  P.app.carryClassIds(rows, null);
  P.app.termStart(rows, 'A2');
  await sendAll(P);
  return {P, seen};
}
async function laptopStart(uid, store) {
  const L = await client(uid + 'l' + Math.random().toString(36).slice(2, 6), uid, store);
  L.app.eval("window.__toasts=[]; showToast=(m)=>window.__toasts.push(m); showUndoToast=(m,fn)=>{window.__toasts.push(m); globalThis.__undo=fn}");
  await L.boot();
  realStart(L, uid);
  return L;
}
const laptopOnly = (uid, seen) => synced(uid, {...withMark(SAMPLE_DESK, '2026-11-07'), ...seen});
{
  const uid = 'live19';
  const {P, seen} = await phoneOnNewSemester(uid);
  const rootBefore = await P.get(P.refs().root), newSubjects = subjectsOf(P.app.termRecords());
  const L = await laptopStart(uid, laptopOnly(uid, seen));
  await until(() => { ticker(L)(); return L.app.eval('!!semesterConflict'); }, 'L19 banner', 20000).catch(() => {});
  check(L.app.eval('!!semesterConflict'), 'L19 the laptop with a laptop-only mark gets the banner', JSON.stringify(L.app.eval('window.__toasts')));
  check(!L.app.eval('window.__toasts').some(t => /Review|conflict/i.test(t)), 'L19 no dead-end toast', JSON.stringify(L.app.eval('window.__toasts')));
  check(subjectsOf(L.app.termRecords()) !== newSubjects && L.marks() === copyMarks(legacy) + 1, 'L19 nothing changed on the laptop before the choice');
  check(JSON.stringify(await P.get(P.refs().root)) === JSON.stringify(rootBefore), 'L19 the laptop never writes the old record');
  await L.app.termPick('account');
  await until(() => { ticker(L)(); return L.marks() === 0; }, 'L19 laptop takes the account', 10000).catch(() => {});
  check(subjectsOf(L.app.termRecords()) === newSubjects && L.marks() === 0, 'L19 "Your account": the laptop shows the new semester, attendance reset');
  check(L.app.termMeta().history.some(h => h.reason === 'This device' && h.records.attendance['2026-11-07']), 'L19 the laptop-only mark is in Past semesters');
  check(!!L.app.deliveryState() && !L.app.eval('!!semesterConflict'), 'L19 the laptop joined the new sync, banner gone');
  // Undo: the laptop's desk again, sent to every device; the phone keeps its copy in Past.
  await globalThis.__undo();
  await sendAll(L);
  await until(() => subjectsOf(P.app.termRecords()) !== newSubjects, 'L19 the phone takes the laptop desk', 15000).catch(() => {});
  check(subjectsOf(P.app.termRecords()) !== newSubjects && !!P.app.termRecords().attendance['2026-11-07'], 'L19 Undo ("This device"): the phone receives the laptop desk');
  check(P.app.termMeta().history.some(h => h.reason === 'This device' && subjectsOf(h.records) === newSubjects), "L19 the phone's own copy is in its Past semesters");
  check(JSON.stringify(await P.get(P.refs().root)) === JSON.stringify(rootBefore), 'L19 the old record is still untouched');
  await P.stop(); await L.stop();
}
{
  const uid = 'live20';
  const {P, seen} = await phoneOnNewSemester(uid);
  // An older version changed the old record since the move: the laptop's desk is still covered by the move-time backup.
  const root = await P.get(P.refs().root); delete root.attSummary; root.attendance['2026-11-09'] = {OLD_0900: 'attended'};
  await P.db.collection('users').doc(uid).set(root);
  const L = await laptopStart(uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  await until(() => { ticker(L)(); return L.marks() === 0; }, 'L20 joins', 20000).catch(() => {});
  check(L.marks() === 0 && subjectsOf(L.app.termRecords()) === subjectsOf(P.app.termRecords()), 'L20 a covered laptop joins with no question and resets its attendance', JSON.stringify(L.app.eval('window.__toasts')));
  check(JSON.stringify(L.app.termRecords().attendanceBaseline) === '{}', "L20 last semester's scans are cleared on the laptop");
  check(L.app.termMeta()?.history.some(h => h.reason === 'Past semester' && copyMarks(h.records) === copyMarks(legacy)), 'L20 last semester is in Past semesters on the laptop');
  check(!L.app.eval('!!semesterConflict'), 'L20 no banner');
  await P.stop(); await L.stop();
}
{
  const uid = 'live21';
  const {P, seen} = await phoneOnNewSemester(uid);
  const L = await laptopStart(uid, laptopOnly(uid, seen));
  await until(() => { ticker(L)(); return L.app.eval('!!semesterConflict'); }, 'L21 banner', 20000).catch(() => {});
  await L.app.termPick('device');
  // The phone marks a class before the laptop's send lands.
  const cd = P.app.attendanceKeyFor(P.app.loadTimetable()[1][0]);
  P.setAttendance('2026-11-09', cd, 'attended');
  check(P.app.termRecords().attendance['2026-11-09']?.[cd] === 'attended', 'L21 the phone marks a class');
  await sendAll(P);
  check(!!(await P.get(P.refs().active)).copy.attendance['2026-11-09']?.[cd], 'L21 the phone mark reaches the account first');
  await sendAll(L);
  await sleep(1500);
  const act = await L.get(L.refs().active);
  const both = act.copy.attendance['2026-11-09']?.[cd] === 'attended' && !!act.copy.attendance['2026-11-07'];
  const asked = !!L.app.eval('safeGetStorage(KEY_TERM_REVIEW, null)');
  check(both || asked, 'L21 a pick racing a phone mark: both marks kept, or the choice is asked', JSON.stringify(Object.keys(act.copy.attendance).slice(-3)));
  check(P.app.termRecords().attendance['2026-11-09']?.[cd] === 'attended' || P.app.termMeta().history.some(h => h.records.attendance['2026-11-09']?.[cd]), "L21 the phone's mark is never lost");
  await P.stop(); await L.stop();
}
{
  const uid = 'live22';
  const {P, seen} = await phoneOnNewSemester(uid);
  const L = await laptopStart(uid, laptopOnly(uid, seen));
  const M = await laptopStart(uid, synced(uid, {...withMark(SAMPLE_DESK, '2026-11-06'), ...seen}));
  await until(() => { ticker(L)(); ticker(M)(); return L.app.eval('!!semesterConflict') && M.app.eval('!!semesterConflict'); }, 'L22 banners', 20000).catch(() => {});
  await Promise.all([L.app.termPick('device'), M.app.termPick('device')]);
  await Promise.all([sendAll(L), sendAll(M)]);
  await sleep(1500);
  const act = await L.get(L.refs().active);
  const kept = c => !!act.copy.attendance[c === L ? '2026-11-07' : '2026-11-06'] || !!c.app.termRecords().attendance[c === L ? '2026-11-07' : '2026-11-06'];
  check(kept(L) && kept(M), 'L22 two devices choosing at once: each mark is in the account or still on its device');
  check([L, M].every(c => c.app.termMeta().history.some(h => h.reason === 'Other device')), "L22 both keep the account's earlier copy in Past semesters");
  await P.stop(); await L.stop(); await M.stop();
}

// ---- L23: three devices and a second account ----
// The phone starts a new semester; a laptop with its own mark and a tablet that was
// offline during the pick. The laptop picks "This device": the phone and, once back
// online, the tablet both take it and keep their own copy in Past semesters. Another
// student's account, on the same server, is never read or written by any of them.
{
  const uid = 'live23', other = 'live23other';
  const {P, seen} = await phoneOnNewSemester(uid);
  const O = await client('l23o', other, structuredClone(SAMPLE_DESK));
  const oRef = O.db.collection('users').doc(other);
  await oRef.set(json(legacy));
  const otherBefore = JSON.stringify((await oRef.get({source: 'server'})).data());
  check(!!(await fails(P.db.collection('users').doc(other).get({source: 'server'}))), "L23 one student's device cannot read another's account");
  const T = await laptopStart(uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  await until(() => { ticker(T)(); return T.marks() === 0; }, 'L23 tablet joins', 20000).catch(() => {});
  check(T.marks() === 0 && !!T.app.deliveryState(), 'L23 the tablet joins the new semester on its own');
  await T.offline();
  const L = await laptopStart(uid, laptopOnly(uid, seen));
  await until(() => { ticker(L)(); return L.app.eval('!!semesterConflict'); }, 'L23 banner', 20000).catch(() => {});
  await L.app.termPick('device');
  await sendAll(L);
  await until(() => !!P.app.termRecords().attendance['2026-11-07'], 'L23 phone takes the pick', 15000).catch(() => {});
  check(!!P.app.termRecords().attendance['2026-11-07'], 'L23 the phone takes the laptop desk');
  await T.online();
  await until(() => { ticker(T)(); return !!T.app.termRecords().attendance['2026-11-07']; }, 'L23 tablet catches up', 20000).catch(() => {});
  check(!!T.app.termRecords().attendance['2026-11-07'], 'L23 the tablet, offline during the pick, takes it when back online');
  check([P, T].every(c => c.app.termMeta().history.some(h => h.reason === 'This device')), 'L23 phone and tablet each keep their earlier desk in Past semesters');
  const subs = c => subjectsOf(c.app.termRecords());
  check(subs(P) === subs(L) && subs(T) === subs(L), 'L23 all three devices end on one desk');
  check(JSON.stringify((await oRef.get({source: 'server'})).data()) === otherBefore, "L23 the other student's account is untouched");
  check(!(await oRef.collection('semesterV1').doc('active').get({source: 'server'})).exists, 'L23 no semester record appears for the other student');
  await P.stop(); await L.stop(); await T.stop(); await O.stop();
}

// ---- L24: a PC stuck on "Still syncing" (the owner's case, 2026-12-16) ----
// The PC joined the new sync, marked a class while offline, and meanwhile the
// phone started a new semester. Its waiting send can never land; the pick
// settles it, with the real rules: "Your account" files the PC's desk in Past semesters.
{
  const uid = 'live24';
  const seen = {cos_cloud_signed_in: 'true', cos_signin_seen: JSON.stringify([uid])};
  const P = await client(uid + 'p', uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  await P.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  await P.boot();
  check(await P.start() === 'migrated', 'L24 the phone moves');
  const L = await laptopStart(uid, synced(uid, {...structuredClone(SAMPLE_DESK), ...seen}));
  await until(() => { ticker(L)(); return !!L.base(); }, 'L24 PC joins', 20000).catch(() => {});
  check(!!L.base(), 'L24 the PC joins the new sync');
  await L.offline();
  L.setAttendance('2026-11-16', L.key(0), 'attended');
  check(!!L.pending(), 'L24 the PC holds an unsent mark');
  const rows = {1: [{subject: 'Compiler Design', code: 'CD', time: '09:00', end: '10:00', type: 'lecture'}], 2: [], 3: [], 4: [], 5: [], 6: [], 0: []};
  P.app.carryClassIds(rows, null);
  P.app.termStart(rows, 'A2');
  await sendAll(P);
  const newSubjects = subjectsOf(P.app.termRecords());
  await L.online();
  await until(() => { ticker(L)(); return L.app.eval('!!semesterConflict'); }, 'L24 banner', 20000).catch(() => {});
  check(L.app.eval('!!semesterConflict'), 'L24 the stuck PC is offered the choice', L.notes.slice(-3).join(' | '));
  check(!!L.pending() && subjectsOf(L.app.termRecords()) !== newSubjects, 'L24 nothing changed on the PC before the choice');
  const before = await P.get(P.refs().active);
  let err = null;
  try { await L.app.termPick('account'); } catch (e) { err = e.message; }
  check(!err, 'L24 "Your account" is accepted (no "Still syncing")', err);
  for (let i = 0; i < 5; i++) { ticker(L)(); await sleep(200); }
  check(subjectsOf(L.app.termRecords()) === newSubjects && L.marks() === 0, 'L24 the PC shows the new semester');
  check(L.app.termMeta().history.some(h => h.reason === 'This device' && h.records.attendance['2026-11-16']), "L24 the PC's unsent mark is in Past semesters");
  await sendAll(L);   // it had unsent changes: one send of the account's own desk, with any tasks it kept
  check(!L.pending(), 'L24 nothing left waiting on the PC');
  const after = await P.get(P.refs().active);
  check(subjectsOf(after.copy) === newSubjects && copyMarks(after.copy) === copyMarks(before.copy), "L24 the account's timetable and attendance are unchanged");
  check(!after.copy.attendance['2026-11-16'], "L24 the PC's filed mark never reaches the account");
  // Syncing works again: a phone mark reaches the PC.
  P.setAttendance('2026-12-14', P.key(0), 'attended');
  await sendAll(P);
  await until(() => { ticker(L)(); return L.marks() === 1; }, 'L24 phone mark reaches the PC', 15000).catch(() => {});
  check(L.marks() === 1, 'L24 a phone mark after the pick reaches the PC');
  await P.stop(); await L.stop();
}

// ---- L25: marks made before the phone connects (just opened) reach the laptop (the owner's case, 2026-12-29) ----
{
  const uid = 'live25';
  const P = await client('l25p', uid), L = await client('l25l', uid);
  await P.db.collection('users').doc(uid).set(json(legacy));
  await console_(uid, true);
  await P.boot(); await L.boot();
  await P.start(); await L.start();
  await until(() => L.base() && L.base() === P.base(), 'L25 both on the same copy');
  const m0 = L.marks();
  // The phone is closed and opened again: two marks before its sync is back.
  P.app.stopSemesterSession();
  P.setAttendance('2026-11-02', P.key(0), 'skipped');
  P.setAttendance('2026-11-02', P.key(1), 'skipped');
  check(!!P.pending(), 'L25 marks made before connecting wait to be sent');
  await P.start();
  await P.app.sendSemester();
  await until(() => L.marks() === m0 + 2, 'L25 laptop gets both marks', 15000).catch(() => {});
  check(L.marks() === m0 + 2 && !P.pending(), 'L25 both marks reach the laptop', `${L.marks() - m0} of 2`);

  // An earlier version left a mark that never waited, and the laptop has moved on since.
  P.app.stopSemesterSession();
  const day = P.app.store.cos_semester_delivery;
  P.setAttendance('2026-10-26', P.key(0), 'skipped');
  P.app.store.cos_semester_delivery = day;
  L.setAttendance('2026-10-26', L.key(1), 'attended');
  await L.app.sendSemester();
  await until(() => !L.pending(), 'L25 laptop sends');
  await P.start();
  for (let i = 0; i < 40 && !(P.marks() === m0 + 4 && L.marks() === m0 + 4); i++) { await P.app.sendSemester(); await sleep(250); }
  check(P.marks() === m0 + 4 && L.marks() === m0 + 4, 'L25 a mark left behind earlier joins the laptop\'s newer one', `${P.marks() - m0} and ${L.marks() - m0} of 4`);
  for (const d of [P, L]) {
    const day = d.app.termRecords().attendance['2026-10-26'] || {};
    check(day[d.key(0)] === 'skipped' && day[d.key(1)] === 'attended', `L25 ${d.name} shows both answers`, JSON.stringify(day));
  }
  check(!P.app.eval('!!semesterConflict') && !L.app.eval('!!semesterConflict'), 'L25 no question about two desks');
  await P.stop(); await L.stop();
}

console.log(failed ? `${failed} check(s) failed` : 'ALL PASS');
process.exit(failed ? 1 : 0);
