// Two independently stored clients, one synthetic emulator identity, real
// Firebase JS SDK 10.8.0 (compat) against the Auth and Firestore emulators.
// Each client is its own app.js instance with its own localStorage.
// Emulator only: project demo-clarity-verification, 127.0.0.1 ports 19099/18080.
//
// Run from the repository root (the SDK is not a repo dependency):
//   npm i --prefix /tmp/fbsdk firebase@10.8.0
//   FIREBASE_SDK_DIR=/tmp/fbsdk/node_modules npx firebase-tools@15.35.0 emulators:exec \
//     --project demo-clarity-verification --config tests/semester-migration/firebase.json \
//     "node tests/semester-migration/two-clients.mjs"
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {loadApp} from '../app-loader.mjs';
import {SAMPLE_DESK} from '../sample-desk.mjs';

const sdkDir = process.env.FIREBASE_SDK_DIR;
if (!sdkDir) throw Error('Set FIREBASE_SDK_DIR to a node_modules folder holding firebase@10.8.0');
const req = createRequire(sdkDir.replace(/\/?$/, '/'));
const firebase = req('firebase/compat/app').default;
req('firebase/compat/firestore');
// Modular Node auth on the same app: compat auth assumes a browser once app-loader defines window.
const {getAuth, connectAuthEmulator, signInWithCustomToken} = req('firebase/auth');
assert.equal(firebase.SDK_VERSION, '10.8.0');

const PROJECT = 'demo-clarity-verification';
globalThis.location = {origin: 'http://127.0.0.1:4199', search: '', href: 'http://127.0.0.1:4199/'};
window.CD_SEMESTER_LOCAL = true;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, what, ms = 8000) => { for (let t = 0; t < ms; t += 50) { if (await fn()) return; await sleep(50); } throw Error('Timed out: ' + what); };
let failed = 0;
const check = (ok, msg, detail = '') => { if (!ok) failed++; console.log(`${ok ? 'PASS' : 'FAIL'} ${msg}${detail ? ' · ' + detail : ''}`); };

// Unsigned custom token: accepted by the Auth emulator only.
const token = uid => { const b = o => Buffer.from(JSON.stringify(o)).toString('base64url'); const now = Math.floor(Date.now() / 1000);
  return `${b({alg: 'none', typ: 'JWT'})}.${b({iss: 'e@demo', sub: 'e@demo', aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit', iat: now, exp: now + 3600, uid})}.`; };

const NAMES = ['startMigrationSession', 'sendSemester', 'setSemesterOffline', 'deliveryState', 'termMeta', 'termRecords',
  'loadTimetable', 'attendanceKeyFor', 'stopSemesterSession', 'migrationState', 'deskCloudCopy', 'migrationRefs',
  'semesterReview', 'semesterReviewItem', 'saveTimetable', 'c2FieldSheetHTML', 'c2ReviewElsewhereHTML',
  'removeOldMarks', 'listUnmatchedAttendanceMarks'];
async function client(name, uid, store = {}, sharedStore = null) {
  const app = loadApp(NAMES, {store, sharedStore});
  const setAttendance = window.setAttendance; // window is shared; keep this instance's copy
  const pickAnswer = window.pickSemesterAnswer;
  const pickField = window.pickSemesterField;
  const notes = [];
  const fa = firebase.initializeApp({projectId: PROJECT, apiKey: 'demo-local', appId: '1:123:web:456'}, name);
  const auth = getAuth(fa._delegate); connectAuthEmulator(auth, 'http://127.0.0.1:19099', {disableWarnings: true});
  const user = (await signInWithCustomToken(auth, token(uid))).user;
  const db = fa.firestore(); db.useEmulator('127.0.0.1', 18080);
  globalThis.__u = user; app.eval('currentUser = globalThis.__u');
  app.eval('state.currentPage = "none"');
  const marks = () => Object.values(app.termRecords().attendance).flatMap(v => Object.keys(v)).length;
  const c = {name, app, db, notes, marks, setAttendance, pickAnswer, pickField,
    start: () => app.startMigrationSession(db, uid, m => notes.push(m), async () => true),
    offline: async () => { await db.disableNetwork(); app.setSemesterOffline(true); },
    online: async () => { await db.enableNetwork(); app.setSemesterOffline(false); await app.sendSemester(); },
    pending: () => app.deliveryState()?.pending || null,
    base: () => app.deliveryState()?.base || null,
    key: i => app.attendanceKeyFor(app.loadTimetable()[1][i]),
    active: async () => (await app.migrationRefs(db, uid).active.get({source: 'server'})).data(),
    stop: async () => { app.stopSemesterSession(); await fa.delete(); }};
  return c;
}
const serverMarks = d => Object.values(d?.copy?.attendance || {}).flatMap(v => Object.keys(v)).length;

// ---- S1: both clients synced, both offline, each marks a different class, reconnect in turn (D2: combine) ----
{
  const uid = 'student1';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a1', uid), B = await client('b1', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  check(await A.start() === 'migrated', 'S1 A migrates the legacy desk');
  const r = await B.start();
  check(['active', 'migrated'].includes(r), 'S1 B joins the active semester', r);
  await until(() => B.app.termMeta()?.id === A.app.termMeta()?.id && B.base(), 'B receives active');
  const before = await A.active();
  check(B.base() === before.token && A.base() === before.token, 'S1 both clients share the server token');
  const m0 = serverMarks(before);
  await A.offline(); await B.offline();
  A.setAttendance('2026-11-02', A.key(0), 'attended');
  B.setAttendance('2026-11-02', B.key(1), 'attended');
  check(!!A.pending() && !!B.pending(), 'S1 both offline edits hold a durable pending marker');
  await A.online();
  await until(async () => !A.pending(), 'A acknowledged');
  const afterA = await A.active();
  check(serverMarks(afterA) === m0 + 1 && afterA.token !== before.token, 'S1 first reconnect (A) is accepted', `server marks ${m0}→${serverMarks(afterA)}`);
  await B.online(); // combines on this device and queues the combined copy
  await B.app.sendSemester(); // the app's retry timer is held by the harness
  await until(async () => !B.pending(), 'B merges and is acknowledged');
  const afterB = await A.active();
  check(afterB.token !== afterA.token && serverMarks(afterB) === m0 + 2, 'S1 second reconnect (B) combines both marks on the server', `server marks ${serverMarks(afterB)} · B notes: ${B.notes.slice(-2).join(' | ')}`);
  check(B.marks() === m0 + 2 && !!B.app.termRecords().attendance['2026-11-02']?.[A.key(0)], 'S1 B has A\'s mark and its own');
  await until(() => A.marks() === m0 + 2, 'A receives the combined semester');
  check(A.base() === afterB.token && !A.pending(), 'S1 A receives the combined semester without a conflict', A.notes.slice(-1)[0]);
  check(A.app.termMeta().history.length === B.app.termMeta().history.length, 'S1 no conflict archive on either device');
  await A.stop(); await B.stop();
}

// ---- S2: both migrate from legacy while offline, then at the same moment ----
{
  const uid = 'student2';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a2', uid), B = await client('b2', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  await A.db.disableNetwork(); await B.db.disableNetwork();
  const off = await Promise.allSettled([A.start(), B.start()]);
  check(off.every(o => o.status === 'rejected' || !['migrated'].includes(o.value)) && !A.app.termMeta() && !B.app.termMeta(),
    'S2 offline start never migrates or treats the cache as empty', off.map(o => o.status === 'rejected' ? o.reason.message : o.value).join(' | '));
  await A.db.enableNetwork(); await B.db.enableNetwork();
  const both = await Promise.allSettled([A.start(), B.start()]);
  const res = both.map(o => o.status === 'rejected' ? 'error:' + o.reason.message : o.value);
  const active = await A.active();
  console.log(`INFO S2 simultaneous start: A=${res[0]} B=${res[1]}`);
  check(!!active && res.includes('migrated'), 'S2 one client wins the simultaneous migration');
  await sleep(1500);
  const loser = res[0] === 'migrated' ? B : A;
  if (!loser.app.termMeta()) await loser.start().catch(e => console.log('INFO S2 loser restart', e.message));
  await until(() => loser.base() === active.token || loser.app.termMeta()?.id === active.term, 'loser converges', 8000).catch(() => {});
  check(loser.app.termMeta()?.id === active.term, 'S2 the other client converges on the accepted semester', `loser notes: ${loser.notes.slice(-2).join(' | ')}`);
  const legacyNow = (await A.db.collection('users').doc(uid).get({source: 'server'})).data();
  check(JSON.stringify(legacyNow) === JSON.stringify(JSON.parse(JSON.stringify(legacy))), 'S2 legacy document unchanged');
  await A.stop(); await B.stop();
}

// ---- S3: lost acknowledgment, then a newer edit from the other device ----
// A's write commits but A dies before recording it; B then edits on top.
{
  const uid = 'student3';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a3', uid), B = await client('b3', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  await A.start(); await B.start();
  await until(() => B.base() && B.base() === A.base(), 'B joins');
  await A.offline();
  A.setAttendance('2026-11-02', A.key(0), 'attended');
  const unacked = A.app.store.cos_semester_delivery;
  await A.online(); await until(() => !A.pending(), 'A commit');
  // Storage as it was when the app died after the commit, before recording the acknowledgment.
  const killed = {...structuredClone(A.app.store), cos_semester_delivery: unacked};
  await until(() => !!B.app.termRecords().attendance['2026-11-02']?.[B.key(0)], 'B receives A');
  B.setAttendance('2026-11-02', B.key(1), 'attended');
  await B.app.sendSemester(); await until(() => !B.pending(), 'B commit');
  const newer = await B.active();
  await A.stop();
  const A2 = await client('a3r', uid, killed);
  check(!!A2.pending(), 'S3 restarted A still holds the pending write it already committed');
  const r = await A2.start(); await A2.app.sendSemester(); await sleep(1500);
  const now = await B.active();
  check(now.token === newer.token, 'S3 restarted A does not overwrite B\'s newer edit', r);
  console.log(`INFO S3 restarted A: pending ${!!A2.pending()}, has B's mark ${!!A2.app.termRecords().attendance['2026-11-02']?.[A2.key(1)]}, notes: ${A2.notes.slice(-2).join(' | ')}`);
  check(!A2.pending() && !!A2.app.termRecords().attendance['2026-11-02']?.[A2.key(1)], 'S3 restarted A converges (its write is already on the server)');
  await A2.stop(); await B.stop();
}

// ---- S4: offline restart with the app killed, then reconnect ----
{
  const uid = 'student4';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a4', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  await A.start();
  await A.offline();
  A.setAttendance('2026-11-02', A.key(0), 'attended');
  const killed = structuredClone(A.app.store);
  const m0 = serverMarks(await (async () => { await A.db.enableNetwork(); const d = await A.active(); return d; })());
  await A.stop();
  Object.defineProperty(globalThis.navigator, 'onLine', {value: false, configurable: true});
  const A2 = await client('a4r', uid, killed);
  await A2.db.disableNetwork();
  const r = await A2.start();
  check(r === 'offline' && !!A2.pending(), 'S4 restart while offline keeps the pending mark', r);
  Object.defineProperty(globalThis.navigator, 'onLine', {value: true, configurable: true});
  await A2.online(); await until(() => !A2.pending(), 'A2 commit');
  const d = await A2.active();
  check(serverMarks(d) === m0 + 1, 'S4 mark reaches the server once after reconnect', `${m0}→${serverMarks(d)}`);
  await A2.stop();
}

// ---- S5: both offline, both change the SAME class differently (D2: keep for review) ----
{
  const uid = 'student5';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a5', uid), B = await client('b5', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  await A.start(); await B.start();
  await until(() => B.app.termMeta()?.id === A.app.termMeta()?.id && B.base(), 'B receives active');
  await A.offline(); await B.offline();
  A.setAttendance('2026-11-02', A.key(0), 'attended');
  B.setAttendance('2026-11-02', B.key(0), 'skipped');
  await A.online();
  await until(async () => !A.pending(), 'A acknowledged');
  const afterA = await A.active();
  await B.online();
  await sleep(1500);
  const afterB = await A.active();
  check(afterB.token === afterA.token && afterB.copy.attendance['2026-11-02'][A.key(0)] === 'attended', 'S5 same class on both devices does not overwrite A');
  check(!!B.pending() && B.app.termRecords().attendance['2026-11-02'][B.key(0)] === 'skipped', 'S5 B keeps its own mark for review', B.notes.slice(-1)[0]);
  const item = B.app.semesterReviewItem('2026-11-02', B.key(0));
  check(item?.mine === 'skipped' && item?.theirs === 'attended' && !item.pick, 'S5 B offers both answers on the review card', JSON.stringify(item));
  // The student picks a third answer: it goes to the server and to A.
  check(B.pickAnswer('2026-11-02', B.key(0), 'cancelled') === true, 'S5 B takes the pick');
  await B.app.sendSemester(); // combines with the pick
  check(B.notes.slice(-1)[0] === 'Your choice is saved' && !B.app.semesterReview(), 'S5 the pick settles the class', B.notes.slice(-1)[0]);
  await B.app.sendSemester(); // the app's retry timer is held by the harness
  await until(async () => !B.pending(), 'B sends the pick');
  const settled = await A.active();
  check(settled.copy.attendance['2026-11-02'][A.key(0)] === 'cancelled', 'S5 server has the picked answer');
  await until(() => A.app.termRecords().attendance['2026-11-02']?.[A.key(0)] === 'cancelled', 'A receives the pick');
  check(!B.app.semesterReview() && B.app.termRecords().attendance['2026-11-02'][B.key(0)] === 'cancelled', 'S5 the review card is gone once settled');
  await A.stop(); await B.stop();
}

// ---- S6 (G6): the desk grows past the cloud size limit, then shrinks ----
{
  const uid = 'student6';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a6', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  await A.start();
  const m0 = serverMarks(await A.active());
  A.app.eval(`state.customTasks.push(...Array.from({length: 5000}, (_, i) => ({id: 'big' + i, title: 'Big ' + i, notes: 'x'.repeat(1000), subject: 'General', done: false})))`);
  A.setAttendance('2026-11-02', A.key(0), 'attended');
  const delay0 = A.app.eval('semesterChannel.delay');
  await A.app.sendSemester();
  check(A.notes.slice(-1)[0]?.startsWith('Cloud copy full') && !!A.pending(), 'S6 a desk too large to sync stays on the phone, marked unsent', A.notes.slice(-1)[0]);
  check(A.app.eval('semesterChannel.delay') === delay0, 'S6 no retry loop while the desk is too large', `delay ${delay0}→${A.app.eval('semesterChannel.delay')}`);
  check(serverMarks(await A.active()) === m0, 'S6 nothing reaches the server while too large');
  A.app.eval(`state.customTasks = state.customTasks.filter(t => !String(t.id).startsWith('big'))`);
  A.setAttendance('2026-11-02', A.key(1), 'attended'); // the next edit sends again
  await A.app.sendSemester();
  await until(async () => !A.pending(), 'A sends once the desk fits');
  check(serverMarks(await A.active()) === m0 + 2, 'S6 both marks sync once the desk fits', A.notes.slice(-1)[0]);
  await A.stop();
}

// ---- S7 (G1): both offline, both change the timetable differently, plus a mark on B ----
{
  const uid = 'student7';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a7', uid), B = await client('b7', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  await A.start(); await B.start();
  await until(() => B.app.termMeta()?.id === A.app.termMeta()?.id && B.base(), 'B receives active');
  const room = (c, r) => { const tt = structuredClone(c.app.loadTimetable()); tt[1][0].room = r; c.app.saveTimetable(tt); };
  await A.offline(); await B.offline();
  room(A, 'Room A'); room(B, 'Room B');
  B.setAttendance('2026-11-02', B.key(1), 'attended');
  await A.online();
  await until(async () => !A.pending(), 'A acknowledged');
  const afterA = await A.active();
  await B.online();
  await sleep(1500);
  check((await A.active()).token === afterA.token, 'S7 a timetable changed on both devices does not overwrite A');
  const r = B.app.semesterReview();
  check(r?.fields.length === 1 && r.fields[0].field === 'customTimetable' && !r.items.length && !!B.pending(),
    'S7 B offers the timetable as one choice', B.notes.slice(-1)[0]);
  check(B.app.loadTimetable()[1][0].room === 'Room B', 'S7 B keeps its own timetable until the choice');
  const line = B.app.c2ReviewElsewhereHTML('2026-11-10'), sheet = B.app.c2FieldSheetHTML(r.fields[0]);
  check(line.includes('data-key="review-field:customTimetable"') && line.includes('>timetable</button> changed on both devices'), 'S7 Today\'s line points to the choice', line.replace(/<[^>]+>/g, ''));
  check(/Timetable<\/h3>/.test(sheet) && sheet.includes('data-c2-side="mine"') && sheet.includes('data-c2-side="theirs"') &&
    /This device<small>\d+ classes a week · Mon .+, Room B</.test(sheet) && /Your other device<small>\d+ classes a week · Mon .+, Room A</.test(sheet) &&
    sheet.includes('Decide later'), 'S7 the sheet tells the two versions apart', sheet.match(/<small>[^<]+/g)?.join(' | '));
  check(B.pickField('customTimetable', 'other') === false, 'S7 an unknown choice is refused');
  check(B.pickField('customTimetable', 'theirs') === true, 'S7 B takes the other device\'s timetable');
  await B.app.sendSemester(); // combines with the choice
  check(B.notes.slice(-1)[0] === 'Your choice is saved' && !B.app.semesterReview(), 'S7 the choice settles the timetable', B.notes.slice(-1)[0]);
  await B.app.sendSemester();
  await until(async () => !B.pending(), 'B sends the choice');
  const settled = await A.active();
  check(settled.copy.customTimetable[1][0].room === 'Room A' && settled.copy.attendance['2026-11-02']?.[B.key(1)] === 'attended',
    'S7 server has A\'s timetable and B\'s mark');
  await until(() => A.app.termRecords().attendance['2026-11-02']?.[A.key(1)] === 'attended', 'A receives B\'s mark');
  check(A.app.loadTimetable()[1][0].room === 'Room A' && B.app.loadTimetable()[1][0].room === 'Room A', 'S7 both devices end on the same timetable');
  await A.stop(); await B.stop();
}

// ---- S8 (G2): an older app version keeps writing the old record ----
{
  const uid = 'student8';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const A = await client('a8', uid);
  const rootRef = A.db.collection('users').doc(uid);
  await rootRef.set(JSON.parse(JSON.stringify(legacy)));
  check(await A.start() === 'migrated', 'S8 A moves the account');
  const B = await client('b8', uid);
  check(['active', 'migrated'].includes(await B.start()), 'S8 B joins the moved account');
  await sleep(500);
  const OLD = 'Update your other phone. Marks made there aren\'t syncing.';
  const oldWrite = async change => { const d = (await rootRef.get({source: 'server'})).data(); delete d.attSummary; change(d); await rootRef.set(d); };
  const k = A.key(0), before = await A.active();
  await oldWrite(d => { d.attendance['2026-11-20'] = {[k]: 'attended'}; });
  await until(() => A.notes.includes(OLD) && B.notes.includes(OLD), 'old-version notice on both phones');
  check(A.notes.filter(n => n === OLD).length === 1, 'S8 an old version\'s mark shows the update notice once', A.notes.slice(-1)[0]);
  check(B.notes.filter(n => n === OLD).length === 1, 'S8 the other open phone shows the notice once too', B.notes.slice(-1)[0]);
  const after = await A.active();
  check(!after.copy.attendance['2026-11-20'] && after.token === before.token, 'S8 the old version\'s mark is not copied into the new sync');
  check((await rootRef.get({source: 'server'})).data().attendance['2026-11-20']?.[k] === 'attended', 'S8 the old record keeps the old version\'s mark (not overwritten)');
  check(!A.app.termRecords().attendance['2026-11-20'], 'S8 this phone\'s marks are untouched');
  const n = A.notes.length, nb = B.notes.length;
  await oldWrite(d => { d.customTasks.push({id: 'old1', title: 'From the old app', subject: 'General', done: false, updatedAt: Date.now()}); });
  // Either open phone may be the one that picks the change up.
  const got = () => [...A.notes.slice(n), ...B.notes.slice(nb)].includes('Older device changes received.');
  await until(async () => got() && (await A.active()).copy.customTasks.some(t => t.id === 'old1'), 'task arrives', 10000).catch(() => {});
  await sleep(500);
  check(got() && !A.notes.slice(n).includes(OLD) && (await A.active()).copy.customTasks.some(t => t.id === 'old1'), 'S8 a task from the old version still arrives, with no second notice', `A: ${A.notes.slice(n).join(' | ')} · B: ${B.notes.slice(nb).join(' | ')}`);
  check(!B.notes.slice(nb).includes(OLD), 'S8 no second notice on the other phone either', B.notes.slice(nb).join(' | '));
  const m = A.notes.length, mb = B.notes.length;
  await oldWrite(d => { d.attendance['2026-11-21'] = {[k]: 'skipped'}; });
  await until(() => A.notes.length > m && B.notes.includes(OLD, mb), 'second notice');
  check(A.notes.slice(m).join('|') === OLD, 'S8 a later old-version mark shows the notice again', A.notes.slice(m).join(' | '));
  check(B.notes.slice(mb).filter(x => x === OLD).length === 1, 'S8 the other phone shows the later notice once', B.notes.slice(mb).join(' | '));
  await A.stop(); await B.stop();
}

// ---- S9 (scenario 16): the app open in two tabs, sharing one phone's storage ----
{
  const uid = 'student9';
  const legacy = loadApp(['deskCloudCopy'], {store: SAMPLE_DESK}).deskCloudCopy();
  const shared = {};
  const T1 = await client('t1', uid, {}, shared);
  await T1.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  check(await T1.start() === 'migrated', 'S9 tab 1 moves the account');
  const T2 = await client('t2', uid, {}, shared);
  const r = await T2.start();
  check(['active', 'migrated'].includes(r), 'S9 tab 2 joins the same copy', r);
  const m0 = serverMarks(await T1.active());
  T1.setAttendance('2026-11-02', T1.key(0), 'attended');
  // Both tabs see the same queued save and send it at the same moment.
  await Promise.all([T1.app.sendSemester(), T2.app.sendSemester()]).catch(() => {});
  await until(async () => !T1.pending() && serverMarks(await T1.active()) === m0 + 1, 'mark sent', 10000).catch(() => {});
  const after = await T1.active();
  check(serverMarks(after) === m0 + 1 && !T1.pending(), 'S9 a save sent by both tabs lands once', `server ${serverMarks(after)} of ${m0 + 1}`);
  check(![...T1.notes, ...T2.notes].some(n => /Conflict|Changed on both|choose/i.test(n)) && !T1.app.semesterReview(),
    'S9 no conflict or review card from the two tabs', [...T1.notes, ...T2.notes].slice(-3).join(' | '));
  T2.setAttendance('2026-11-02', T2.key(1), 'attended');
  await Promise.all([T1.app.sendSemester(), T2.app.sendSemester()]).catch(() => {});
  await until(async () => !T2.pending() && serverMarks(await T1.active()) === m0 + 2, 'second mark', 10000).catch(() => {});
  const end = await T1.active();
  check(serverMarks(end) === m0 + 2 && end.copy.attendance['2026-11-02']?.[T1.key(0)] === 'attended' && end.copy.attendance['2026-11-02']?.[T1.key(1)] === 'attended',
    'S9 marks from each tab both reach the server', `server ${serverMarks(end)}`);
  await T1.stop(); await T2.stop();
}

// ---- S10: old marks removed on A while B is offline with a new mark: they stay removed ----
{
  const uid = 'student10';
  const OLD = {'2026-10-27': {PHY_0900: 'attended', CHEM_1100: 'skipped'}};
  const desk = {...SAMPLE_DESK, cos_attendance: JSON.stringify({...JSON.parse(SAMPLE_DESK.cos_attendance || '{}'), ...OLD})};
  const legacy = loadApp(['deskCloudCopy'], {store: structuredClone(desk)}).deskCloudCopy();
  const A = await client('a10', uid), B = await client('b10', uid);
  await A.db.collection('users').doc(uid).set(JSON.parse(JSON.stringify(legacy)));
  check(await A.start() === 'migrated', 'S10 A migrates a desk with old marks');
  await B.start();
  await until(() => B.app.termMeta()?.id === A.app.termMeta()?.id && B.base() === A.base(), 'B joins');
  check(A.app.listUnmatchedAttendanceMarks().length === 2 && B.app.listUnmatchedAttendanceMarks().length === 2, 'S10 both phones have the 2 old marks');
  await B.offline();
  B.setAttendance('2026-11-02', B.key(1), 'attended');
  const removed = A.app.removeOldMarks(A.app.listUnmatchedAttendanceMarks());
  check(removed.length === 2, 'S10 A removes both old marks');
  await A.app.sendSemester();
  await until(async () => !A.pending() && !(await A.active()).copy.attendance['2026-10-27'], 'A removal sent', 10000).catch(() => {});
  await B.online(); await B.app.sendSemester();
  await until(async () => !B.pending(), 'B merges', 10000).catch(() => {});
  const end = await A.active();
  check(!end.copy.attendance['2026-10-27'], 'S10 the server keeps them removed after B reconnects', JSON.stringify(end.copy.attendance['2026-10-27'] || null));
  check(end.copy.attendance['2026-11-02']?.[B.key(1)] === 'attended', 'S10 B\'s offline mark still arrives');
  check(B.app.listUnmatchedAttendanceMarks().length === 0, 'S10 B no longer has the old marks', `${B.app.listUnmatchedAttendanceMarks().length} left`);
  await until(() => A.app.listUnmatchedAttendanceMarks().length === 0 && !!A.app.termRecords().attendance['2026-11-02']?.[B.key(1)], 'A converges', 10000).catch(() => {});
  check(A.app.listUnmatchedAttendanceMarks().length === 0, 'S10 A stays without them and has B\'s mark');
  await A.stop(); await B.stop();
}

console.log(failed ? `${failed} check(s) failed` : 'ALL PASS');
process.exit(failed ? 1 : 0);
