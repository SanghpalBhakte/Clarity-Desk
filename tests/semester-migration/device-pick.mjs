// When two devices disagree (docs/ARCHITECTURE.md): a device whose desk is
// already in the account joins with no question; one that holds something the
// account lacks gets one choice (This device / Your account) that keeps both
// copies. In-memory Firestore stand-in; the emulator version is live-switch L19 to L22.
import assert from 'node:assert/strict';
import { loadApp } from '../app-loader.mjs';
import { SAMPLE_DESK, DS, LAB } from '../sample-desk.mjs';

globalThis.CD_SEMESTER_LOCAL = true;
globalThis.location = { origin: 'http://127.0.0.1:4199' };
const clone = structuredClone, eq = assert.deepEqual;
const stableEq = (a, b) => { try { eq(a, b); return true; } catch { return false; } };
const ROOT = 'users/A', ACTIVE = ROOT + '/semesterV1/active', BACKUP = ROOT + '/semesterV1/legacyOriginal';
const NAMES = ['deskCloudCopy', 'termStart', 'termMeta', 'termRecords', 'carryClassIds', 'connectSemesterEmulator', 'attendanceKeyFor',
  'loadTimetable', 'sendSemester', 'reviewMigration', 'deliveryState', 'reconcileLegacy', 'startMigrationSession', 'termCovered',
  'termPick', 'stopSemesterSession', 'deskBackupSnapshot', 'restoreDeskFromBackup', 'guardTermCopy'];
let count = 0;
const pass = (x) => console.log(++count, 'PASS', x);

// `now`: a later start (a reload after a crash), default the loader's clock.
function make(store = {}, now) {
  const a = loadApp(NAMES, { store: clone(store), ...(now ? { now } : {}) });
  a.notes = [];
  a.eval("state.currentPage='none';renderPage=()=>{};showSigninReviewModal=()=>{};showStaleSubjectsModal=()=>{};currentUser={uid:'A'}");
  a.eval('showToast=(m)=>{globalThis.__toasts.push(m)};showUndoToast=(m,fn)=>{globalThis.__toasts.push(m);globalThis.__undo=fn}');
  return a;
}
globalThis.__toasts = [];
// A Firestore stand-in: server reads, transactions, and listeners told of every write.
function db(data) {
  const docs = new Map(data ? [[ROOT, clone(data)]] : []), listeners = new Map();
  const snap = (k) => ({ exists: docs.has(k), metadata: { fromCache: false, hasPendingWrites: false }, data: () => clone(docs.get(k)) });
  const tell = (k) => { for (const fn of listeners.get(k) || []) fn(snap(k)); };
  function ref(path) {
    return { path, collection: (k) => ref(path + '/' + k), doc: (k) => ref(path + '/' + k),
      get: async () => { if (client.deny) throw Error('denied'); return snap(path); },
      onSnapshot(_, fn) { if (!listeners.has(path)) listeners.set(path, new Set()); listeners.get(path).add(fn); fn(snap(path)); return () => listeners.get(path).delete(fn); } };
  }
  const client = { docs, tell, app: { options: { projectId: 'demo-clarity-verification' } }, collection: (k) => ref(k),
    put(k, v) { docs.set(k, clone(v)); tell(k); },
    async runTransaction(fn) {
      const writes = [];
      const result = await fn({ get: (r) => r.get(), set: (r, v) => writes.push([r.path, clone(v)]), update: (r, v) => writes.push([r.path, { ...docs.get(r.path), ...clone(v) }]) });
      for (const [k, v] of writes) docs.set(k, v);
      for (const [k] of writes) tell(k);
      return result;
    } };
  return client;
}
const settle = () => new Promise((r) => setTimeout(r, 0));
const marks = (r) => Object.values(r?.attendance || {}).reduce((n, d) => n + Object.keys(d || {}).length, 0);
const subjects = (r) => [...new Set(Object.values(r?.customTimetable || {}).flat().map((c) => c.subject))].sort().join(',');
const NEW_ROWS = { 1: [{ ...DS, subject: 'Compiler Design', code: 'CD', time: '09:00' }], 2: [LAB], 3: [], 4: [], 5: [], 6: [], 0: [] };
const legacy = make(SAMPLE_DESK).deskCloudCopy();
const OLD_SUBJECTS = subjects(legacy);

// The owner's case: the phone moved the desk and started a new semester (new
// timetable, attendance reset). The account's copy has none of last term's marks.
async function phoneOnNewSemester() {
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  P.carryClassIds(NEW_ROWS, null);
  P.termStart(NEW_ROWS, 'A2');
  await P.sendSemester(); await settle();
  assert.equal(marks(c.docs.get(ACTIVE).copy), 0, 'account copy is the new semester');
  assert.notEqual(subjects(c.docs.get(ACTIVE).copy), OLD_SUBJECTS);
  return { c, P };
}
// A laptop that signed in to this account before (its sign-in question is long answered).
async function laptop(c, store) {
  const L = make({ ...store, cos_signin_seen: JSON.stringify(['A']) });
  const result = await L.startMigrationSession(c, 'A', (m) => L.notes.push(m), async () => true);
  await settle(); await settle();
  return { L, result };
}
const conflict = (a) => a.eval('semesterConflict');
const storeKeys = (a) => Object.keys(a.store).filter((k) => a.store[k] != null).sort();

// 1. Covered: everything the laptop has is in the account (its marks are in the
// move-time backup), even though an old device has since changed the old record.
{
  const { c } = await phoneOnNewSemester();
  c.put(ROOT, { ...legacy, attendance: { ...legacy.attendance, '2026-11-09': { X: 'attended' } } });   // old record drifted
  const { L, result } = await laptop(c, SAMPLE_DESK);
  assert.equal(result, 'active');
  eq(subjects(L.termRecords()), subjects(c.docs.get(ACTIVE).copy), 'laptop shows the new timetable');
  assert.equal(marks(L.termRecords()), 0, 'laptop attendance is reset to the new semester');
  assert.ok(L.deliveryState()?.uid === 'A', 'laptop joined the new sync: ' + L.notes.join(' | ') + ' ' + JSON.stringify(globalThis.__errs || []));
  const past = L.termMeta().history.find((h) => h.reason === 'Past semester');
  assert.ok(past && marks(past.records) === marks(legacy), 'last semester is in Past semesters on the laptop');
  assert.equal(conflict(L), null);
  assert.ok(!L.notes.some((n) => /Review|conflict/i.test(n)), 'no question, no conflict note: ' + L.notes.join(' | '));
  assert.equal(c.docs.get(ROOT).attendance['2026-11-09'].X, 'attended', 'old record untouched');
  pass('a covered laptop joins with no question, gets the new semester, keeps last semester in Past');
}

// 1b. Both devices already on the new sync; the phone starts a new semester.
// The laptop takes it (attendance reset, scans cleared) and keeps last term in Past.
{
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  const { L } = await laptop(c, SAMPLE_DESK);
  assert.ok(L.deliveryState()?.uid === 'A', 'laptop joined first');
  P.carryClassIds(NEW_ROWS, null);
  P.termStart(NEW_ROWS, 'A2');
  await P.sendSemester(); await settle(); await settle();
  eq(subjects(L.termRecords()), subjects(P.termRecords()), 'laptop has the new timetable');
  assert.equal(marks(L.termRecords()), 0, 'attendance reset on the laptop');
  eq(L.termRecords().attendanceBaseline, {}, 'last term\'s scans cleared');
  eq(L.termRecords().markSubjects, {});
  assert.ok(L.termMeta().history.some((h) => h.reason === 'Past semester' && marks(h.records) === marks(legacy)), 'last semester in Past on the laptop');
  assert.equal(conflict(L), null);
  assert.equal(L.deliveryState()?.id, P.termMeta().id, 'laptop follows the new semester');
  pass('a joined laptop takes a new semester started on the phone and resets its attendance');
}

// 2. Differs: one laptop-only mark the account never had. Banner, not a toast.
async function differing() {
  const { c, P } = await phoneOnNewSemester();
  const store = clone(SAMPLE_DESK), att = JSON.parse(store.cos_attendance);
  const key = make(SAMPLE_DESK).attendanceKeyFor(JSON.parse(store.cos_custom_timetable)[1][0]);
  assert.ok(!att['2026-11-07'], 'the sample desk has no mark that day');
  att['2026-11-07'] = { [key]: 'attended' };
  store.cos_attendance = JSON.stringify(att);
  globalThis.__toasts = [];
  const { L } = await laptop(c, store);
  return { c, P, L, key };
}
{
  const { L } = await differing();
  const x = conflict(L);
  assert.ok(x && x.uid === 'A', 'conflict recorded');
  assert.ok(!L.notes.some((n) => /Review required|Review needed|Older device conflict/.test(n)), 'no dead-end note: ' + L.notes.join(' | '));
  assert.ok(!globalThis.__toasts.some((n) => /Review|conflict/i.test(n)), 'no toast');
  assert.ok(L.eval('deskConflictLineHTML()').includes('This device and your account have different desks. Choose one.'));
  // The sheet: each side lists its classes, marks and what only it has.
  let sheet = '';
  try { sheet = L.eval('deskPickSheetHTML()'); } catch (e) { sheet = 'threw: ' + e.message; }
  const smalls = (sheet.match(/<small>/g) || []).length;
  assert.equal(smalls, 6, 'three detail lines per side: ' + sheet.slice(0, 400));
  assert.ok(/Only here: its timetable, 4 marks/.test(sheet) && /0 marks/.test(sheet), "each side says what only it has: " + (sheet.match(/<small>[^<]*<\/small>/g) || []).join(' '));
  assert.equal(subjects(L.termRecords()), OLD_SUBJECTS, 'nothing changed on the laptop yet');
  pass('a laptop with a laptop-only mark gets the banner, not a toast, and keeps its desk');
}

// 3. "Your account": the account copy becomes current, the laptop's desk goes to Past.
{
  const { c, L, key } = await differing();
  const before = marks(L.termRecords()), keysBefore = storeKeys(L);
  const rootBefore = clone(c.docs.get(ROOT)), activeBefore = clone(c.docs.get(ACTIVE));
  await L.termPick('account'); await settle();
  eq(subjects(L.termRecords()), subjects(activeBefore.copy));
  assert.equal(marks(L.termRecords()), 0);
  const mine = L.termMeta().history.find((h) => h.reason === 'This device');
  assert.ok(mine && marks(mine.records) === before && mine.records.attendance['2026-11-07'][key] === 'attended', 'laptop desk in Past as This device');
  assert.equal(conflict(L), null, 'banner gone');
  assert.equal(L.deliveryState()?.uid, 'A', 'joined');
  // Lists are kept from both sides: here the laptop saved the sample's file under its own id,
  // so that link goes up. The account's timetable and attendance stay exactly as they were.
  for (let i = 0; i < 3 && L.deliveryState()?.pending; i++) { await L.sendSemester(); await settle(); }
  assert.ok(!L.deliveryState()?.pending, 'nothing left to send');
  eq(c.docs.get(ROOT), rootBefore, 'old record untouched');
  eq(L.eval(`termRecords(${JSON.stringify(c.docs.get(ACTIVE).copy)})`), L.eval(`termRecords(${JSON.stringify(activeBefore.copy)})`), "account's desk untouched");
  assert.ok(!c.docs.get(ACTIVE).copy.attendance?.['2026-11-07'], "the laptop's mark did not reach the account");
  assert.ok(keysBefore.every((k) => storeKeys(L).includes(k)), 'no stored key removed');
  pass('"Your account" makes the account copy current and files this device in Past semesters');
}

// 4. "This device": a new revision the phone takes, with its old copy filed in Past.
async function pickedDevice() {
  const s = await differing();
  await s.L.termPick('device'); await settle();
  await s.L.sendSemester(); await settle(); await settle();
  return s;
}
{
  const { c, P, L } = await pickedDevice();
  const head = c.docs.get(ACTIVE).copy.semesterHead;
  assert.equal(subjects(c.docs.get(ACTIVE).copy), OLD_SUBJECTS, 'account now has the laptop desk');
  assert.ok(Array.isArray(head.picks) && head.picks.includes(head.revision), 'the revision is marked as a pick');
  assert.equal(subjects(P.termRecords()), OLD_SUBJECTS, 'phone received it');
  const old = P.termMeta().history.find((h) => h.reason === 'This device');
  assert.ok(old && subjects(old.records) !== OLD_SUBJECTS, "phone's own copy is in its Past semesters");
  assert.ok(L.termMeta().history.some((h) => h.reason === 'Other device' && marks(h.records) === 0), "account's copy is in the laptop's Past semesters");
  assert.equal(conflict(L), null);
  pass('"This device" sends a new revision; the phone takes it and files its own copy in Past');
}

// 4b. The phone was offline for the pick and the laptop edited again: still archived.
{
  const { c, P, L, key } = await differing();
  P.stopSemesterSession();
  await L.termPick('device'); await L.sendSemester(); await settle();
  L.eval(`setAttendance('2026-11-11','${key}','attended')`); await L.sendSemester(); await settle();
  await P.connectSemesterEmulator(c, 'A', () => {}, false); await settle(); await settle();
  assert.ok(P.termMeta().history.some((h) => h.reason === 'This device' && subjects(h.records) !== OLD_SUBJECTS), 'archived after a later edit');
  assert.equal(subjects(P.termRecords()), OLD_SUBJECTS);
  pass('a phone that missed the pick revision still files its copy in Past');
}

// 5. Undo puts the previous side back, on both devices.
{
  const { c, P, L } = await pickedDevice();
  const undo = globalThis.__undo;
  assert.equal(typeof undo, 'function', 'Undo offered');
  await undo(); await settle(); await L.sendSemester(); await settle(); await settle();
  assert.equal(marks(L.termRecords()), 0, 'laptop back on the account copy');
  assert.notEqual(subjects(c.docs.get(ACTIVE).copy), OLD_SUBJECTS, 'account back on the phone copy');
  assert.notEqual(subjects(P.termRecords()), OLD_SUBJECTS, 'phone back too');
  const n = L.termMeta().history.length;
  await L.termPick(L.termMeta().history.find((h) => h.reason === 'This device')); await L.sendSemester(); await settle();
  await L.termPick(L.termMeta().history.find((h) => h.reason === 'Other device' && marks(h.records) === 0)); await L.sendSemester(); await settle();
  assert.ok(L.termMeta().history.length <= n + 1, 'repeated picks add no duplicate entries');
  pass('Undo and repeated picks: both copies stay, no duplicates');
}

// 6. "Use this copy" in Past semesters is the same pick.
{
  const { c, L } = await differing();
  const accountCopy = L.termMeta().history.find((h) => h.reason === 'Other device');
  assert.ok(accountCopy, "the account's copy was filed in Past semesters");
  await L.termPick(accountCopy); await settle();
  assert.equal(marks(L.termRecords()), 0);
  eq(subjects(L.termRecords()), subjects(c.docs.get(ACTIVE).copy));
  assert.equal(conflict(L), null);
  assert.ok(L.eval('showSemesterHistory.toString()').includes('Use this copy'));
  pass('"Use this copy" from Past semesters picks that copy');
}

// 7. An older app writing the old record: one message, not a repeating toast.
{
  const { c, P } = await phoneOnNewSemester();
  await P.startMigrationSession(c, 'A', (m) => P.notes.push(m), async () => true); await settle();
  P.notes.length = 0;
  for (let i = 0; i < 3; i++) { c.put(ROOT, { ...legacy, customTasks: [], semesterHead: { bad: i } }); await settle(); await settle(); }
  const said = P.notes.filter((n) => n === 'A device is on an old version. Open it and refresh.');
  assert.equal(said.length, 1, P.notes.join(' | '));
  assert.ok(!P.notes.some((n) => /Older device conflict/.test(n)));
  pass('an old-version writer gives one message');
}

// 8. Safety: failed reads, invalid copies and waiting sends never auto-join or remove anything.
{
  const { c } = await phoneOnNewSemester();
  c.deny = true;
  const L = make(SAMPLE_DESK), before = clone(L.store);
  await assert.rejects(L.startMigrationSession(c, 'A', () => {}, async () => true));
  eq(L.store, before, 'a failed read changes nothing');
  c.deny = false;
  const bad = clone(c.docs.get(ACTIVE)); bad.copy.attendance = null; c.docs.set(ACTIVE, bad);
  const L2 = make(SAMPLE_DESK), before2 = clone(L2.store);
  await L2.startMigrationSession(c, 'A', () => {}, async () => true); await settle();
  eq(L2.store.cos_attendance, before2.cos_attendance, 'an invalid copy is never applied');
  eq(L2.store.cos_custom_timetable, before2.cos_custom_timetable);
  pass('failed reads and invalid copies never join or remove anything');
}
{
  const a = make(), r = (o) => ({ group: 'A2', customTimetable: {}, attendance: {}, attendanceBaseline: {}, attendanceLive: {}, markSubjects: {}, ...o });
  const scan = { present: 10, absent: 2, leave: 0, notEntered: 0, figuresUpTo: '2026-11-01' };
  assert.ok(a.termCovered(r({ attendanceBaseline: { DS: { ...scan, updatedAt: '2026-11-02T00:00:00Z' } } }), [r({ attendanceBaseline: { DS: { ...scan, updatedAt: '2026-11-05T00:00:00Z', subjectName: 'x' } } })]).covered,
    'same counts with other metadata are covered');
  assert.ok(!a.termCovered(r({ attendanceBaseline: { DS: { ...scan, present: 11 } } }), [r({ attendanceBaseline: { DS: scan } })]).covered, 'different counts are not');
  assert.ok(!a.termCovered(r({ group: 'B1' }), [r()]).covered, 'a different group is not');
  assert.ok(a.termCovered(r({ group: '' }), [r()]).covered, 'no group is covered');
  pass('termCovered compares scans by their counts and dates only');
}
// 8b. Storage full, another account, a crash part way: nothing lost, banner back.
{
  const { L } = await differing();
  const before = clone(L.store);
  L.eval("globalThis.__set=localStorage.setItem;localStorage.setItem=()=>{throw Error('full')}");
  await assert.rejects(L.termPick('device'));
  L.eval('localStorage.setItem=globalThis.__set');
  eq(L.store, before, 'storage full: nothing changed');
  assert.ok(conflict(L), 'storage full: banner stays');
  L.eval("currentUser={uid:'B'}");
  await assert.rejects(L.termPick('account'));
  L.eval("currentUser={uid:'A'}");
  eq(L.store, before, 'another account: nothing changed');
  pass('storage full or another account: the pick changes nothing and the banner stays');
}
{
  const { c, L, key } = await differing();
  L.eval("setDelivery=()=>{throw Error('cut')}");
  await assert.rejects(L.termPick('device'));
  // Reload: the same stored desk in a new app.
  const { L: again } = await laptop(c, L.store);
  assert.ok(conflict(again), 'after the cut the banner is back');
  assert.equal(again.termRecords().attendance['2026-11-07'][key], 'attended', 'the laptop-only mark is still the desk');
  assert.ok(again.termMeta().history.some((h) => h.reason === 'Other device'), "the account's copy is in Past semesters");
  pass('a crash part way through a pick keeps both desks and shows the banner again');
}

// 9. A backup holding the new entries restores and keeps them.
{
  const { L } = await differing();
  await L.termPick('account'); await settle();
  const snap = L.deskBackupSnapshot();
  const R = make();
  R.restoreDeskFromBackup(clone(snap));
  assert.ok(R.termMeta()?.history.some((h) => h.reason === 'This device'), 'This device entry survives a backup round trip');
  pass('backups keep the new Past semesters entries');
}
// 15. Other accounts on the old sync are unaffected, as on the code before this change:
// a same-semester copy with no edit here applies (scans merge, nothing extra cleared),
// and with an unsent scan here the copy is held, so the scan is never lost.
{
  const P = make(SAMPLE_DESK);
  P.carryClassIds(NEW_ROWS, null);
  P.termStart(NEW_ROWS, 'A2');
  P.eval("safeSetStorage(KEY_ATTENDANCE_BASELINE, {PHONE_SCAN: {present: 5, absent: 0, updatedAt: 1}})");
  P.deskCloudCopy();   // stamps the revision both devices share
  const base = clone(P.store);
  P.eval("{ const a = safeGetStorage(KEY_ATTENDANCE, {}) || {}; a['2026-12-01'] = {X_0900: 'attended'}; safeSetStorage(KEY_ATTENDANCE, a); }");
  const next = JSON.stringify(P.deskCloudCopy());
  const L = make(base);
  L.eval('applyDeskFromCloud(' + next + ')');
  assert.ok(L.termRecords().attendance['2026-12-01'], "the phone's mark arrives");
  assert.ok(L.termRecords().attendanceBaseline.PHONE_SCAN, 'scans of the same semester stay');
  const M = make(base);
  M.eval("safeSetStorage(KEY_ATTENDANCE_BASELINE, {PHONE_SCAN: {present: 5, absent: 0, updatedAt: 1}, LOCAL_SCAN: {present: 3, absent: 1, updatedAt: 2}})");
  M.eval('applyDeskFromCloud(' + next + ')');
  assert.ok(M.termRecords().attendanceBaseline.LOCAL_SCAN, 'an unsent scan here is kept');
  pass('same semester on the old sync: copies apply as before, an unsent scan is never lost');
}
// 16. The phone changes the timetable within the same semester; a laptop whose desk
// is covered joins with no question and shows the new timetable. Its old timetable
// is not filed as a stray Past semesters entry (second-device L15) and is not lost:
// a covered desk is in the move-time backup, which nothing ever changes.
{
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  P.eval('safeSetStorage(KEY_CUSTOM_TIMETABLE, ' + JSON.stringify(NEW_ROWS) + '); enqueueSemester()');
  await P.sendSemester(); await settle();
  assert.notEqual(subjects(c.docs.get(ACTIVE).copy), OLD_SUBJECTS, 'the account has the new timetable');
  const { L } = await laptop(c, SAMPLE_DESK);
  assert.ok(L.deliveryState()?.uid === 'A', 'the covered laptop joins');
  eq(subjects(L.termRecords()), subjects(c.docs.get(ACTIVE).copy), 'the laptop shows the new timetable');
  assert.ok(!L.termMeta()?.history.length, 'no stray Past semesters entry');
  const backup = [...c.docs.entries()].find(([k]) => /legacyOriginal/.test(k))?.[1];
  assert.equal(subjects(backup?.root), OLD_SUBJECTS, 'the old timetable is kept in the move-time backup');
  pass('a covered join that changes only the timetable: no stray entry, the old one stays in the backup');
}
// 17. Review (Codex): a laptop with the old sync's waiting mark and no record of when it
// last matched the account still resets to the new semester when its desk is covered.
{
  const { c } = await phoneOnNewSemester();
  const { L } = await laptop(c, { ...SAMPLE_DESK, cos_sync_waiting: JSON.stringify({ uid: 'A' }) });
  assert.ok(L.deliveryState()?.uid === 'A', 'the laptop joins: ' + L.notes.join(' | '));
  assert.equal(marks(L.termRecords()), 0, 'its attendance resets to the new semester');
  eq(subjects(L.termRecords()), subjects(c.docs.get(ACTIVE).copy), 'it shows the new timetable');
  assert.equal(conflict(L), null);
  pass('a waiting mark from the old sync does not hold last term on a covered join');
}
// 18. Review (Codex): the sign-in question holds the new semester; "Keep both" then still
// resets scans and mark subjects, not merges last term's into the new one.
{
  const { c } = await phoneOnNewSemester();
  const L = make(SAMPLE_DESK);   // never signed in to this account here: the sign-in question shows
  L.eval('showSigninReviewModal=()=>{globalThis.__held=true}');
  globalThis.__held = false;
  await L.startMigrationSession(c, 'A', (m) => L.notes.push(m), async () => true);
  await settle(); await settle();
  assert.ok(globalThis.__held || L.eval('!!signinHold'), 'the sign-in question holds the copy');
  L.eval("applySigninChoice('both')");
  await settle();
  eq(L.termRecords().attendanceBaseline, {}, "last term's scans are not merged into the new semester");
  eq(L.termRecords().markSubjects, {}, "nor last term's mark subjects");
  pass('Keep both after the sign-in question still resets scans for a new semester');
}
// 19 to 23. The owner's PC (2026-12-16): joined the new sync, then made changes on the
// old desk that were never sent, while the phone started a new semester. Every send is
// refused (the account moved on), so the changes wait forever and "Still syncing"
// blocked the pick. Its stored queue had a pending token and a chain of two.
const PC_DAY = '2026-11-16';   // a Monday: the sample class is on day 1
async function stuckPC() {
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  const { L } = await laptop(c, SAMPLE_DESK);
  assert.ok(L.deliveryState()?.base, 'the PC joined the new sync');
  L.stopSemesterSession();
  const key = L.attendanceKeyFor(JSON.parse(SAMPLE_DESK.cos_custom_timetable)[1][0]);
  L.eval(`setAttendance('${PC_DAY}','${key}','attended')`);   // the change that never left
  const d = L.deliveryState();
  L.store.cos_semester_delivery = JSON.stringify({ ...d, pending: 'a'.repeat(32), chain: ['b'.repeat(32), 'c'.repeat(32)] });
  P.carryClassIds(NEW_ROWS, null); P.termStart(NEW_ROWS, 'A2'); await P.sendSemester(); await settle();
  globalThis.__toasts = [];
  await L.connectSemesterEmulator(c, 'A', (m) => L.notes.push(m), false); await settle();
  await L.sendSemester(); await settle(); await settle();
  return { c, P, L, key, pcDesk: clone(L.termRecords()) };
}
const pcMark = (r, key) => r?.attendance?.[PC_DAY]?.[key] === 'attended';
const termOf = (copy) => { const { customTimetable, attendance, attendanceBaseline, attendanceLive, markSubjects } = copy; return { customTimetable, attendance, attendanceBaseline, attendanceLive, markSubjects }; };
{
  const { c, P, L, key, pcDesk } = await stuckPC();
  assert.ok(L.deliveryState()?.pending, 'the PC still holds its unsent changes');
  assert.ok(pcMark(L.termRecords(), key) && subjects(L.termRecords()) === OLD_SUBJECTS, 'nothing changed on the PC before the choice: ' + [pcMark(L.termRecords(), key), subjects(L.termRecords()), L.notes.join(' | ')].join(' / '));
  assert.ok(conflict(L), 'the PC is offered the choice, not only a note: ' + L.notes.join(' | '));
  assert.ok(L.eval('deskConflictLineHTML()').includes('Choose one.'));
  const activeBefore = clone(c.docs.get(ACTIVE)), phoneBefore = clone(P.termRecords());
  await L.termPick('account'); await settle(); await settle();
  eq(subjects(L.termRecords()), subjects(activeBefore.copy), "the PC shows the account's timetable");
  assert.equal(marks(L.termRecords()), 0, 'and its attendance');
  const mine = L.termMeta().history.find((h) => h.reason === 'This device');
  assert.ok(mine && pcMark(mine.records, key) && stableEq(mine.records, pcDesk), "the PC's desk, unsent change included, is in Past semesters");
  assert.ok(!(L.deliveryState().chain || []).some((t) => /^[abc]{32}$/.test(t)) && !/^a{32}$/.test(L.deliveryState().pending || ''), 'the stuck queue is gone');
  // It had unsent changes, so it sends once: the account's own desk (with any tasks it kept).
  await L.sendSemester(); await settle(); await settle();
  assert.ok(!L.deliveryState().pending, 'nothing left waiting on the PC');
  eq(termOf(c.docs.get(ACTIVE).copy), termOf(activeBefore.copy), "the account's timetable and attendance are unchanged");
  assert.ok(!pcMark(c.docs.get(ACTIVE).copy, key), "the PC's filed change never reaches the account");
  eq(P.termRecords(), phoneBefore, 'the phone is untouched');
  assert.equal(conflict(L), null, 'banner gone');
  // Syncing works again both ways: a phone mark reaches the PC.
  const row = P.termRecords().customTimetable[1][0];
  P.eval(`setAttendance('2026-12-14','${P.attendanceKeyFor(row)}','attended')`);
  await P.sendSemester(); await settle(); await settle();
  assert.equal(marks(L.termRecords()), 1, 'a phone mark after the pick reaches the PC: ' + L.notes.join(' | '));
  pass('a PC stuck on "Still syncing" picks "Your account": switches and files its desk with the unsent change');
}
{
  const { c, P, L, key } = await stuckPC();
  await L.termPick('device'); await settle();
  await L.sendSemester(); await settle(); await settle();
  assert.equal(subjects(c.docs.get(ACTIVE).copy), OLD_SUBJECTS, "the account now has the PC's desk");
  assert.ok(pcMark(c.docs.get(ACTIVE).copy, key), 'including the change that was never sent');
  assert.ok(pcMark(P.termRecords(), key), 'the phone received it');
  assert.ok(P.termMeta().history.some((h) => h.reason === 'This device' && subjects(h.records) !== OLD_SUBJECTS), "the phone's own desk is in its Past semesters");
  assert.ok(!L.deliveryState().pending, 'nothing left waiting on the PC');
  await globalThis.__undo(); await settle(); await L.sendSemester(); await settle(); await settle();
  assert.notEqual(subjects(c.docs.get(ACTIVE).copy), OLD_SUBJECTS, 'Undo: the account is back on the new semester');
  assert.notEqual(subjects(P.termRecords()), OLD_SUBJECTS, 'Undo: the phone too');
  pass('a stuck PC picks "This device": its desk with the unsent change reaches every device; Undo puts it back');
}
{
  const { c, L, key } = await stuckPC();
  await L.termPick('account'); await settle();
  await L.sendSemester(); await settle();   // the pick's one send (80 ms in the app) goes before a tap on Undo
  await globalThis.__undo(); await settle(); await L.sendSemester(); await settle(); await settle();
  assert.ok(pcMark(L.termRecords(), key) && subjects(L.termRecords()) === OLD_SUBJECTS, "Undo: the PC's desk is back on the PC");
  assert.ok(pcMark(c.docs.get(ACTIVE).copy, key), 'and is sent as the chosen desk');
  pass('Undo after "Your account" on a stuck PC brings its own desk back and sends it');
}
// 22. A waiting change that can still land is not thrown away: the pick waits and sends it.
{
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  const { L } = await laptop(c, SAMPLE_DESK);
  const key = L.attendanceKeyFor(JSON.parse(SAMPLE_DESK.cos_custom_timetable)[1][0]);
  L.eval(`clearTimeout(semesterChannel.timer);setAttendance('${PC_DAY}','${key}','attended');clearTimeout(semesterChannel.timer)`);
  const waiting = L.deliveryState().pending;
  assert.ok(waiting && L.deliveryState().base === c.docs.get(ACTIVE).token, 'a change waiting on the current account copy');
  const n = L.termMeta()?.history.length || 0;
  await assert.rejects(L.termPick('account'), /Still syncing/);
  await settle(); await settle();
  const retry = L.timers.find((t) => t.ms === 0);
  assert.ok(retry, 'the pick schedules the send at once');
  await retry.fn(); await settle(); await settle();
  assert.equal(c.docs.get(ACTIVE).token, waiting, 'the pick sent the waiting change instead of waiting forever: ' + JSON.stringify(L.deliveryState()) + ' ' + L.notes.slice(-2).join(' | '));
  assert.ok(pcMark(c.docs.get(ACTIVE).copy, key), 'the change is in the account');
  await L.termPick('account'); await settle();
  assert.ok(pcMark(L.termRecords(), key), 'the change is still on the PC');
  assert.equal(L.termMeta()?.history.length || 0, n, 'nothing filed twice');
  pass('a waiting change that can still land is sent, never dropped');
}
// 23. A send in flight: the pick waits and changes nothing.
{
  const { L } = await stuckPC();
  const before = clone(L.store);
  L.eval('semesterChannel.busy = new Promise(() => {})');
  await assert.rejects(L.termPick('account'), /Still syncing/);
  eq(L.store, before, 'nothing changed while a send is in flight');
  assert.ok(conflict(L), 'banner stays');
  L.eval('semesterChannel.busy = null');
  pass('a send in flight: the pick waits and changes nothing');
}
// 24. Review (Codex): a send reached the account but its acknowledgment was lost, then the
// phone started a new semester. The token is in the account's landed list, yet the send
// can never be confirmed across semesters: the PC is offered the choice, never stuck.
{
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  const { L } = await laptop(c, SAMPLE_DESK);
  const key = L.attendanceKeyFor(JSON.parse(SAMPLE_DESK.cos_custom_timetable)[1][0]);
  L.eval(`clearTimeout(semesterChannel.timer);setAttendance('${PC_DAY}','${key}','attended');clearTimeout(semesterChannel.timer)`);
  const unacknowledged = L.deliveryState();
  await L.sendSemester(); await settle(); await settle();
  assert.equal(c.docs.get(ACTIVE).token, unacknowledged.pending, 'the send landed');
  L.stopSemesterSession();
  L.store.cos_semester_delivery = JSON.stringify(unacknowledged);   // the acknowledgment was lost
  P.carryClassIds(NEW_ROWS, null); P.termStart(NEW_ROWS, 'A2'); await P.sendSemester(); await settle();
  assert.ok((c.docs.get(ACTIVE).landed || []).includes(unacknowledged.pending), "the token is in the new semester's landed list");
  await L.connectSemesterEmulator(c, 'A', (m) => L.notes.push(m), false); await settle();
  await L.sendSemester(); await settle(); await settle();
  assert.ok(conflict(L), 'the PC is offered the choice: ' + L.notes.join(' | '));
  await L.termPick('account'); await settle();
  eq(subjects(L.termRecords()), subjects(c.docs.get(ACTIVE).copy), "the PC takes the account's desk");
  assert.ok(L.termMeta().history.some((h) => h.reason === 'This device' && pcMark(h.records, key)), "its desk is in Past semesters");
  pass('a send confirmed only in the new semester\'s landed list does not leave the PC stuck');
}
// 25. Review (Codex): the waiting send carries the whole desk. A task the PC added while
// stuck and a task the phone added both survive "Your account", on the PC and the account.
{
  const { c, P, L } = await stuckPC();
  const addTask = (a, id) => a.eval(`{ const t = loadCustomTasks(); t.push({id: '${id}', title: '${id}', dueDate: '2026-12-20', taskType: 'assignment', updatedAt: Date.now()}); safeSetStorage(KEY_CUSTOM_TASKS, t); state.customTasks = loadCustomTasks(); syncToCloud(); }`);
  const ids = (list) => (list || []).map((t) => t.id).sort().join(',');
  addTask(L, 'pc-task'); await L.sendSemester(); await settle();
  assert.ok(conflict(L), 'still asked after the PC adds a task');
  addTask(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
  assert.ok(ids(c.docs.get(ACTIVE).copy.customTasks).includes('phone-task'), "the phone's task is in the account");
  await L.termPick('account'); await settle();
  await L.sendSemester(); await settle(); await settle();
  const here = ids(L.eval('loadCustomTasks()'));
  assert.ok(here.includes('pc-task') && here.includes('phone-task'), 'the PC keeps its task and gets the phone task: ' + here);
  const there = ids(c.docs.get(ACTIVE).copy.customTasks);
  assert.ok(there.includes('pc-task') && there.includes('phone-task'), 'the account gets the PC task and keeps the phone task: ' + there);
  assert.ok(!L.deliveryState().pending, 'nothing left waiting');
  pass('"Your account" on a stuck PC keeps tasks added on both devices');
}
// 26. Review (Codex): "This device" replaces the account's lists whole when it sends, so
// the account's tasks merge in first: the phone's task is not dropped.
{
  const { c, P, L } = await stuckPC();
  const addTask = (a, id) => a.eval(`{ const t = loadCustomTasks(); t.push({id: '${id}', title: '${id}', dueDate: '2026-12-20', taskType: 'assignment', updatedAt: Date.now()}); safeSetStorage(KEY_CUSTOM_TASKS, t); state.customTasks = loadCustomTasks(); syncToCloud(); }`);
  const ids = (list) => (list || []).map((t) => t.id).sort().join(',');
  addTask(L, 'pc-task'); await L.sendSemester(); await settle();
  addTask(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
  await L.termPick('device'); await settle();
  await L.sendSemester(); await settle(); await settle();
  const there = ids(c.docs.get(ACTIVE).copy.customTasks);
  assert.ok(there.includes('pc-task') && there.includes('phone-task'), 'the account keeps both tasks: ' + there);
  assert.ok(ids(P.eval('loadCustomTasks()')).includes('pc-task') && ids(P.eval('loadCustomTasks()')).includes('phone-task'), 'the phone has both tasks');
  assert.equal(subjects(c.docs.get(ACTIVE).copy), OLD_SUBJECTS, "the account has the PC's desk");
  pass('"This device" on a stuck PC keeps tasks added on both devices');
}
// 27. Review (Codex): storage fails while the PC joins the account's copy: the waiting
// queue is kept (nothing it never sent is dropped) and picking again works.
{
  const { L } = await stuckPC();
  const queue = L.deliveryState();
  L.eval("globalThis.__receive = receiveSemester; receiveSemester = () => { throw Error('quota exceeded') }");
  await assert.rejects(L.termPick('account'), /quota/);
  eq(L.deliveryState(), queue, 'the waiting queue is kept');
  L.eval('receiveSemester = globalThis.__receive');
  await L.termPick('account'); await settle();
  assert.equal(conflict(L), null, 'picking again works');
  assert.ok(L.termMeta().history.some((h) => h.reason === 'This device'), "the PC's desk is in Past semesters");
  pass('a failure while joining keeps the waiting queue; picking again works');
}
// 28 and 29. Review (Codex): storage fails part way. "Your account" whose task write fails
// sends nothing (its lists would replace the account's newer ones); "This device" whose
// desk switch fails puts the merged tasks back, so "Nothing changed" is true.
const addTaskTo = (a, id) => a.eval(`{ const t = loadCustomTasks(); t.push({id: '${id}', title: '${id}', dueDate: '2026-12-20', taskType: 'assignment', updatedAt: Date.now()}); safeSetStorage(KEY_CUSTOM_TASKS, t); state.customTasks = loadCustomTasks(); syncToCloud(); }`);
const taskIds = (list) => (list || []).map((t) => t.id).sort().join(',');
{
  const { c, P, L, key } = await stuckPC();
  addTaskTo(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
  const queue = L.deliveryState();
  // A full phone: the task save returns false (safeSetStorage), so the account's copy is not synced here.
  L.eval("globalThis.__sss = safeSetStorage; safeSetStorage = (k, v) => k === KEY_CUSTOM_TASKS ? false : globalThis.__sss(k, v)");
  await assert.rejects(L.termPick('account'), /space/i);
  eq(L.deliveryState(), queue, 'the waiting queue is kept, not marked synced');
  assert.ok(conflict(L), 'the choice is still offered');
  assert.equal(L.eval('viewedTerm'), queue.id, "the queue still matches the desk on screen");
  // Edits and repeated sends while still full must not overwrite the account's lists either.
  L.eval(`setAttendance('2026-11-23','${key}','attended'); syncToCloud()`);
  for (let i = 0; i < 2; i++) { await L.sendSemester(); await settle(); await settle(); }
  assert.ok(taskIds(c.docs.get(ACTIVE).copy.customTasks).includes('phone-task'), "an edit while full keeps the account's task: " + taskIds(c.docs.get(ACTIVE).copy.customTasks));
  L.eval('safeSetStorage = globalThis.__sss');
  await L.termPick('account'); await settle(); await L.sendSemester(); await settle(); await settle();
  assert.equal(conflict(L), null, 'with space again, picking works');
  assert.ok(taskIds(L.eval('loadCustomTasks()')).includes('phone-task'), 'the PC now has the phone task');
  assert.ok(taskIds(c.docs.get(ACTIVE).copy.customTasks).includes('phone-task'), "the account keeps the phone's task");
  pass('"Your account" on a full phone: not marked synced, an edit meanwhile overwrites nothing, picking again works');
}
{
  const { P, L } = await stuckPC();
  addTaskTo(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
  const tasksBefore = L.store.cos_custom_tasks, linksBefore = L.store.cos_custom_links, stonesBefore = L.store.cos_tombstones;
  L.eval("globalThis.__tt = termTransaction; termTransaction = () => { throw Error('quota exceeded') }");
  await assert.rejects(L.termPick('device'), /quota/);
  L.eval('termTransaction = globalThis.__tt');
  assert.equal(L.store.cos_custom_tasks, tasksBefore, 'tasks put back');
  assert.equal(L.store.cos_custom_links, linksBefore, 'links put back');
  assert.equal(L.store.cos_tombstones, stonesBefore, 'delete markers put back');
  assert.ok(!taskIds(L.eval('state.customTasks')).includes('phone-task'), 'the tasks on screen match what is saved');
  assert.ok(conflict(L), 'banner stays; picking again works');
  pass('"This device" whose switch fails puts the merged tasks back');
}
// 30. Review (Codex): a delete marker that fails to save is a failed merge: "This device"
// stops and puts the lists back, so the phone's deletion is never undone.
{
  const { c, P, L } = await stuckPC();
  P.eval("safeSetStorage(KEY_TOMBSTONES, [...safeGetStorage(KEY_TOMBSTONES, []), {id: 'deleted-on-phone', deletedAt: Date.now()}]); syncToCloud()");
  await P.sendSemester(); await settle(); await settle();
  const stones = (copy) => (copy?.tombstones || []).map((t) => t.id);
  assert.ok(stones(c.docs.get(ACTIVE).copy).includes('deleted-on-phone'), 'the account has the delete marker');
  const listsBefore = [L.store.cos_custom_tasks, L.store.cos_custom_links, L.store.cos_tombstones];
  L.eval("globalThis.__sss = safeSetStorage; safeSetStorage = (k, v) => k === KEY_TOMBSTONES ? false : globalThis.__sss(k, v)");
  await assert.rejects(L.termPick('device'), /space/i);
  eq([L.store.cos_custom_tasks, L.store.cos_custom_links, L.store.cos_tombstones], listsBefore, 'lists put back');
  L.eval('safeSetStorage = globalThis.__sss');
  await L.termPick('device'); await settle(); await L.sendSemester(); await settle(); await settle();
  assert.ok(stones(c.docs.get(ACTIVE).copy).includes('deleted-on-phone'), 'the delete marker survives the pick');
  pass('a delete marker that fails to save stops "This device"; with space, the deletion survives');
}
// 31. Review (Codex): the same semester, another device sent meanwhile (mergeBehind), and
// this device cannot save the merged lists: it holds and sends nothing, then catches up.
{
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  const { L } = await laptop(c, SAMPLE_DESK);
  L.stopSemesterSession();
  addTaskTo(P, 'phone-task'); await P.sendSemester(); await settle();
  const key = L.attendanceKeyFor(JSON.parse(SAMPLE_DESK.cos_custom_timetable)[1][0]);
  L.eval("globalThis.__sss = safeSetStorage; safeSetStorage = (k, v) => k === KEY_CUSTOM_TASKS ? false : globalThis.__sss(k, v)");
  await L.connectSemesterEmulator(c, 'A', (m) => L.notes.push(m), false); await settle();
  assert.ok(!L.eval('loadCustomTasks()').some((t) => t.id === 'phone-task'), 'the PC could not save the phone task');
  L.eval(`setAttendance('${PC_DAY}','${key}','attended'); syncToCloud()`);
  for (let i = 0; i < 3; i++) { await L.sendSemester(); await settle(); await settle(); }
  assert.ok(taskIds(c.docs.get(ACTIVE).copy.customTasks).includes('phone-task'), "while full, the account keeps the phone's task: " + taskIds(c.docs.get(ACTIVE).copy.customTasks));
  assert.ok(L.notes.includes('Saved locally · retry pending'), 'the student sees it waits: ' + L.notes.slice(-3).join(' | '));
  L.eval('safeSetStorage = globalThis.__sss');
  // Nothing new happens on either device: the scheduled retry alone catches up.
  for (let i = 0; i < 4 && L.deliveryState()?.pending; i++) {
    const retry = [...L.timers].reverse().find((t) => /sendSemester\(ch\)/.test(String(t.fn)));
    assert.ok(retry, 'a retry is scheduled');
    L.timers.splice(L.timers.indexOf(retry), 1); retry.fn(); await settle(); await settle();
  }
  const there = c.docs.get(ACTIVE).copy;
  assert.ok(taskIds(there.customTasks).includes('phone-task') && pcMark(there, key), 'with space, both the phone task and the PC mark reach the account');
  pass('a merge that cannot save its lists holds and sends nothing, then catches up');
}
// 32 and 33. Review (Codex): a failure part way through "Your account" (after the join
// started, or when the switch's journal cannot be written) puts every stored value back.
// The stamp clock only moves forward (observeStamp), so it is not put back.
const changedKeys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => k !== 'cos_sync_clock' && a[k] !== b[k]).sort();
for (const [label, inject] of [
  ['after the join started', "globalThis.__orig = applyDeskFromCloud; applyDeskFromCloud = () => { throw Error('quota exceeded') }; globalThis.__undoInject = () => { applyDeskFromCloud = globalThis.__orig }"],
  ['when the journal cannot be written', "globalThis.__orig = termTransaction; termTransaction = () => { throw Error('quota exceeded') }; globalThis.__undoInject = () => { termTransaction = globalThis.__orig }"],
  ['after the copy applied, saving that it is synced', "globalThis.__orig = setDelivery; setDelivery = (v) => { if (v && v.base && !v.pending) throw Error('quota exceeded'); return globalThis.__orig(v) }; globalThis.__undoInject = () => { setDelivery = globalThis.__orig }"],
  ['at the final send', "globalThis.__orig = setDelivery; setDelivery = (v) => { if (v && v.pending && v.base !== 'x') throw Error('quota exceeded'); return globalThis.__orig(v) }; globalThis.__undoInject = () => { setDelivery = globalThis.__orig }"],
]) {
  const { c, P, L, key } = await stuckPC();
  addTaskTo(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
  P.eval("safeSetStorage(KEY_TOMBSTONES, [...safeGetStorage(KEY_TOMBSTONES, []), {id: 't-lab', deletedAt: Date.now()}]); safeSetStorage(KEY_ATT_TARGET, 85); syncToCloud()");
  await P.sendSemester(); await settle(); await settle();
  const before = clone(L.store), queue = L.deliveryState();
  L.eval(inject);
  await assert.rejects(L.termPick('account'));
  L.eval('globalThis.__undoInject()');
  const diff = changedKeys(before, L.store);
  assert.deepEqual(diff, [], `${label}: every stored value is back: ${diff.join(', ')}`);
  assert.equal(L.eval('viewedTerm'), queue.id, `${label}: the desk on screen matches its queue`);
  assert.ok(conflict(L), `${label}: the choice is offered again`);
  L.eval(`setAttendance('2026-11-23','${key}','attended')`);
  assert.ok(L.termRecords().attendance['2026-11-23'], `${label}: marking still works`);
  await L.termPick('account'); await settle(); await L.sendSemester(); await settle(); await settle();
  assert.equal(conflict(L), null, `${label}: picking again works`);
  assert.ok(taskIds(c.docs.get(ACTIVE).copy.customTasks).includes('phone-task'), `${label}: the account keeps its task`);
  pass(`a failure ${label} during "Your account" puts everything back and the choice stays`);
}
// 36. Review (Codex): "This device" is honoured when both desks have the same timetable and
// attendance but different settings: the PC's attendance target reaches the account.
{
  const { c, L } = await stuckPC();
  const acc = c.docs.get(ACTIVE).copy;
  L.eval(`safeSetStorage(KEY_CUSTOM_TIMETABLE, ${JSON.stringify(acc.customTimetable)}); safeSetStorage(KEY_ATTENDANCE, ${JSON.stringify(acc.attendance)});
    safeSetStorage(KEY_ATTENDANCE_BASELINE, ${JSON.stringify(acc.attendanceBaseline)}); safeSetStorage(KEY_ATTENDANCE_LIVE, ${JSON.stringify(acc.attendanceLive)});
    safeSetStorage(KEY_MARK_SUBJECTS, ${JSON.stringify(acc.markSubjects)}); safeSetStorage(KEY_USER_BATCH, ${JSON.stringify(acc.profile?.batch || 'A2')}); safeSetStorage(KEY_ATT_TARGET, 90)`);
  assert.equal(L.eval('termRecordKey(termRecords())'), L.eval(`termRecordKey(termRecords(${JSON.stringify(acc)}))`), 'same timetable and attendance on both');
  globalThis.__undo = undefined; globalThis.__toasts = [];
  await L.termPick('device');
  assert.equal(globalThis.__undo, undefined, 'no Undo that could do nothing');
  assert.ok(globalThis.__toasts.some((t) => /this device’s desk/.test(t)), 'it still says what happened'); await settle(); await L.sendSemester(); await settle(); await settle();
  assert.equal(c.docs.get(ACTIVE).copy.attTarget, 90, "the PC's setting reaches the account: " + c.docs.get(ACTIVE).copy.attTarget);
  assert.equal(L.eval('safeGetStorage(KEY_ATT_TARGET, null)'), 90, 'and stays on the PC');
  pass('"This device" with the same records but other settings sends this desk');
}
// 37. Review (Codex): the same semester. The PC lost the copy both devices started from (a
// failed save on a full device), so its unsent scan and mark can neither merge nor be asked
// about. It is offered the choice instead of "Still syncing" forever, and "Your account"
// replaces its scans whole rather than merging them (which would never match the account).
{
  const c = db(legacy), P = make(SAMPLE_DESK);
  eq(await P.reviewMigration(c, 'A', async () => true), 'migrated');
  await P.connectSemesterEmulator(c, 'A', (m) => P.notes.push(m), false);
  const { L } = await laptop(c, SAMPLE_DESK);
  L.stopSemesterSession();
  const key = L.attendanceKeyFor(JSON.parse(SAMPLE_DESK.cos_custom_timetable)[1][0]);
  L.eval(`safeSetStorage(KEY_ATTENDANCE_BASELINE, {...safeGetStorage(KEY_ATTENDANCE_BASELINE, {}), LOCAL_SCAN: {present: 3, absent: 1, updatedAt: 2}}); setAttendance('${PC_DAY}','${key}','attended'); safeSetStorage(KEY_TERM_SHARED, null)`);
  L.store.cos_semester_delivery = JSON.stringify({ ...L.deliveryState(), pending: 'd'.repeat(32), chain: [] });
  const tokenBefore = c.docs.get(ACTIVE).token;
  P.eval("{ const a = safeGetStorage(KEY_ATTENDANCE, {}) || {}; a['2026-11-02'] = {X_0900: 'attended'}; safeSetStorage(KEY_ATTENDANCE, a); enqueueSemester(); }");
  for (let i = 0; i < 3 && P.deliveryState()?.pending; i++) { await P.sendSemester(); await settle(); }
  assert.notEqual(c.docs.get(ACTIVE).token, tokenBefore, 'the phone sent a change: ' + JSON.stringify(P.deliveryState()) + ' ' + P.notes.slice(-3).join(' | '));
  assert.equal(c.docs.get(ACTIVE).term, L.deliveryState().id, 'the same semester on both');
  await L.connectSemesterEmulator(c, 'A', (m) => L.notes.push(m), false); await settle();
  await L.sendSemester(); await settle(); await settle();
  assert.ok(conflict(L), 'the PC is offered the choice: ' + L.notes.join(' | '));
  await L.termPick('account'); await settle();
  eq(L.termRecords(), clone(L.eval(`termRecords(${JSON.stringify(c.docs.get(ACTIVE).copy)})`)), "the PC's desk is the account's");
  assert.ok(!L.termRecords().attendanceBaseline.LOCAL_SCAN, 'its scan is not merged in');
  assert.ok(L.termMeta().history.some((h) => h.reason === 'This device' && h.records.attendanceBaseline.LOCAL_SCAN && pcMark(h.records, key)), 'its scan and mark are in Past semesters');
  assert.equal(conflict(L), null);
  pass('same semester, merge base lost: the choice is offered and "Your account" replaces scans whole');
}
// 38. Review (Codex): the pick's merge removes a task deleted on the phone: the usual
// "Undo last merge" note is shown once the switch is done (either choice).
for (const side of ['account', 'device']) {
  const { P, L } = await stuckPC();
  assert.ok(L.eval('loadCustomTasks()').some((t) => t.id === 't-lab'), 'the PC has the task');
  P.eval("safeSetStorage(KEY_TOMBSTONES, [...safeGetStorage(KEY_TOMBSTONES, []), {id: 't-lab', deletedAt: Date.now() + 60000}]); syncToCloud()");
  await P.sendSemester(); await settle(); await settle();
  L.eval('showSyncUndoToast = (n) => { globalThis.__mergeNote = n }');
  globalThis.__mergeNote = 0;
  await L.termPick(side); await settle();
  assert.ok(!L.eval('loadCustomTasks()').some((t) => t.id === 't-lab'), `${side}: the deleted task goes`);
  assert.ok(globalThis.__mergeNote > 0, `${side}: the merge note offers it back`);
  pass(`"${side === 'account' ? 'Your account' : 'This device'}": a task the merge removes is offered back`);
}
// 40. Review (Codex): the switch fails, and putting a value back fails too. The old values
// are in the recovery journal, so a reload (startup runs recoverSemester) restores them.
{
  const { P, L } = await stuckPC();
  addTaskTo(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
  const before = clone(L.store);
  L.eval(`globalThis.__tp = termPut; termPut = (k, v) => { if (globalThis.__failTasks && k === KEY_CUSTOM_TASKS) throw Error('quota exceeded'); return globalThis.__tp(k, v) };
    globalThis.__tt = termTransaction; termTransaction = () => { globalThis.__failTasks = true; throw Error('quota exceeded') }`);
  await assert.rejects(L.termPick('device'));
  assert.ok(L.eval('termLocked'), 'the desk is locked: nothing more is written or sent');
  assert.notEqual(L.store.cos_custom_tasks, before.cos_custom_tasks, 'the tasks could not be put back here');
  assert.ok(L.store.cos_semester_pick, 'the old values wait in the desk choice record');
  globalThis.__failTasks = false;
  const R = make(clone(L.store), '2026-11-10T10:01:00+05:30');   // reload, a minute later
  assert.equal(R.store.cos_custom_tasks, before.cos_custom_tasks, 'after a reload the tasks are back');
  assert.ok(!R.store.cos_semester_pick && !R.store.cos_semester_journal, 'and the record is done');
  pass('a restore that fails is finished by the next start from the recovery journal');
}
// 41. Review (Codex): while the first sign-in question is open, a pick changes nothing.
{
  const { c } = await phoneOnNewSemester();
  const store = clone(SAMPLE_DESK), att = JSON.parse(store.cos_attendance);
  const key = make(SAMPLE_DESK).attendanceKeyFor(JSON.parse(store.cos_custom_timetable)[1][0]);
  att['2026-11-07'] = { [key]: 'attended' }; store.cos_attendance = JSON.stringify(att);
  const L = make(store);   // never signed in to this account here
  L.eval('showSigninReviewModal=()=>{globalThis.__held=true}');
  await L.startMigrationSession(c, 'A', (m) => L.notes.push(m), async () => true); await settle(); await settle();
  L.eval('semesterConflict = semesterConflict || {uid: "A", term: "x", copy: {}}');
  const acc = clone(c.docs.get(ACTIVE).copy), mine = clone(L.termRecords()), myStore = clone(L.store);
  // A failed choice puts the sign-in state back too.
  L.eval('signinHold = {uid: "A", data: {}, backupOk: true, later: true}');   // "decide later" on the sign-in question
  L.eval(`globalThis.__tt = termTransaction; termTransaction = () => { throw Error('quota exceeded') }`);
  await assert.rejects(L.termPick('account'));
  L.eval('termTransaction = globalThis.__tt');
  assert.equal(L.eval('signinHold?.later'), true, 'the waiting sign-in question is kept');
  eq(changedKeys(myStore, L.store), [], 'a failed choice changes nothing');
  assert.ok(!L.eval('signinSeenNow.has("A")'), 'the first sign-in is still unanswered');
  // The choice itself answers the first sign-in: no deadlock between the two questions.
  await L.termPick('account'); await settle();
  eq(L.termRecords(), clone(L.eval(`termRecords(${JSON.stringify(acc)})`)), "the account's desk");
  assert.ok(L.termMeta().history.some((h) => stableEq(h.records, mine)), 'this device is in Past semesters');
  assert.equal(L.eval('signinHold'), null, 'no sign-in question left waiting');
  assert.ok(L.eval('signinSeenNow.has("A")'), 'first sign-in answered');
  const backup = JSON.parse(L.store.cos_signin_backup);
  assert.equal(backup.keys.cos_custom_tasks ?? null, myStore.cos_custom_tasks ?? null, 'the sign-in backup is this device as it was');
  assert.equal(conflict(L), null);
  pass('first sign-in: the desk choice answers it, with a backup of this device as it was');
}
// 42. Review (Codex): startup recovery also puts back the merge-undo copy and the shared
// base a desk-choice journal holds (it runs before KEY_TERM_SHARED is declared).
{
  const base = make(SAMPLE_DESK);
  const journal = Object.fromEntries(base.eval('termKeys').map((k) => [k, base.store[k] ?? null]));
  journal.cos_semester_shared = '{"token":"old"}'; journal.cos_sync_prev = '{"at":1}';
  const R = make({ ...SAMPLE_DESK, cos_semester_shared: '{"token":"new"}', cos_sync_prev: '{"at":2}', cos_semester_journal: JSON.stringify(journal) });
  assert.equal(R.store.cos_semester_shared, '{"token":"old"}', 'shared base put back');
  assert.equal(R.store.cos_sync_prev, '{"at":1}', 'merge-undo copy put back');
  assert.ok(!R.store.cos_semester_journal, 'journal done');
  pass('startup recovery puts back the shared base and the merge-undo copy');
}
// 43. Review (Codex): "Your account" on a device with nothing waiting to send but a task
// only it has: the task still reaches the account (the merge's push is kept).
{
  const { P, L } = await stuckPC();
  const op = L.deliveryState();
  L.eval("{ const t = loadCustomTasks(); t.push({id: 'pc-only', title: 'pc-only', dueDate: '2026-12-20', taskType: 'assignment', updatedAt: Date.now()}); safeSetStorage(KEY_CUSTOM_TASKS, t); }");
  L.store.cos_semester_delivery = JSON.stringify({ uid: op.uid, id: op.id, base: op.base });   // nothing queued
  const mine = clone(L.termRecords());
  globalThis.__undo = undefined;
  await L.termPick('account'); await settle();
  assert.ok(L.deliveryState()?.pending, 'the task waits to be sent');
  // Undo at once, while that send still waits (L19 in the emulator): not "Still syncing".
  const fails = [];
  L.eval('globalThis.__st = showToast; showToast = (m, t) => { if (t === "fail") globalThis.__fails.push(m); return globalThis.__st(m, t) }');
  globalThis.__fails = fails;
  await globalThis.__undo(); await settle(); await settle();
  eq(fails, [], 'Undo is not refused');
  assert.ok(stableEq(L.termRecords(), mine), "Undo brings the PC's desk back");
  for (let i = 0; i < 3 && L.deliveryState()?.pending; i++) { await L.sendSemester(); await settle(); }
  assert.ok(!L.deliveryState()?.pending, 'sent');
  await P.sendSemester(); await settle(); await settle();
  assert.ok(taskIds(P.eval('loadCustomTasks()')).includes('pc-only'), "the PC's own task reaches the phone");
  pass('"Your account" still sends a task only this device has, and Undo right after works');
}
// 44. Review (Codex): this device's desk is already in Past semesters as "Other device"
// (filed by an earlier choice). "Your account" keeps it, as "This device", and Undo works.
{
  const { L } = await stuckPC();
  const mine = clone(L.termRecords());
  L.eval("{ const m = termMeta(); m.history.unshift(termArchive('Other device', termRecords(), m.id)); termPut(KEY_TERM, JSON.stringify(m)); }");
  globalThis.__undo = undefined;
  await L.termPick('account'); await settle();
  const kept = L.termMeta().history.filter((h) => stableEq(h.records, mine));
  assert.equal(kept.length, 1, 'kept once');
  assert.equal(kept[0].reason, 'This device');
  assert.ok(globalThis.__undo, 'Undo is offered');
  await globalThis.__undo(); await settle(); await settle();
  assert.ok(stableEq(L.termRecords(), mine), "Undo brings the PC's desk back");
  pass('a desk already filed as "Other device" is kept as "This device" and Undo works');
}
// 45. A crash part way through a desk choice (power loss, the browser killed): the
// storage as it was at that moment is reloaded. The device is back as before the
// choice, is offered it again, and choosing again works. Both choices, every write.
for (const side of ['account', 'device']) {
  for (const at of ['cos_custom_tasks', 'cos_semester_delivery', 'cos_semester', 'cos_semester_shared']) {
    const { c, P, L } = await stuckPC();
    addTaskTo(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
    const before = clone(L.store);
    // Copy the storage the first time the choice writes `at`: what a crash right then leaves.
    let crash = null;
    globalThis.__snap = (k) => { if (!crash && k === at && L.store.cos_semester_pick) crash = clone(L.store); };
    L.eval("{ const set = localStorage.setItem.bind(localStorage), del = localStorage.removeItem.bind(localStorage); localStorage.setItem = (k, v) => { set(k, v); globalThis.__snap(k); }; localStorage.removeItem = (k) => { del(k); globalThis.__snap(k); }; }");
    await L.termPick(side); await settle();
    if (!crash) continue;   // that write is not part of this choice
    const R = make(crash, '2026-11-10T10:01:00+05:30');   // the restart, a minute later
    eq(changedKeys(before, R.store), [], `${side}, crash at ${at}: back as before`);
    await R.connectSemesterEmulator(c, 'A', (m) => R.notes.push(m), false); await settle(); await R.sendSemester(); await settle(); await settle();
    assert.ok(conflict(R), `${side}, crash at ${at}: the choice is offered again`);
    await R.termPick(side); await settle();
    assert.equal(conflict(R), null, `${side}, crash at ${at}: choosing again works`);
    assert.ok(!R.store.cos_semester_pick, 'no record left');
    pass(`a crash during "${side === 'account' ? 'Your account' : 'This device'}" (at ${at}) is put back at the next start`);
  }
}
// 46. A finished choice leaves no record: a reload changes nothing.
{
  const { L } = await stuckPC();
  await L.termPick('account'); await settle();
  assert.ok(!L.store.cos_semester_pick, 'no record left');
  const after = clone(L.store), R = make(clone(after));
  eq(changedKeys(after, R.store), [], 'a reload changes nothing');
  pass('a finished desk choice leaves no recovery record');
}
// 47. No room for the record: the choice still works, as before it existed.
{
  const { L } = await stuckPC();
  L.eval(`globalThis.__tp3 = termPut; termPut = (k, v) => { if (k === 'cos_semester_pick' && v !== null) throw Error('quota exceeded'); return globalThis.__tp3(k, v) }`);
  await L.termPick('account'); await settle();
  assert.equal(conflict(L), null, 'chosen');
  pass('with no room for the recovery record, the choice still works');
}
// 48. Startup recovery that cannot run stops (nothing writes over half-restored data)
// and says why on the page. An unreadable desk-choice record is dropped instead.
{
  const base = make(SAMPLE_DESK);
  const journal = Object.fromEntries(base.eval('termKeys').map((k) => [k, base.store[k] ?? null]));
  const start = (store) => {
    // Keep the fake page the loader makes (it is put back after the start fails).
    let page = null; const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
    Object.defineProperty(globalThis, 'document', { configurable: true, get: () => page, set: (d) => { if (d) page = d; } });
    let error = null, app = null;
    try { app = make(store); } catch (e) { error = e; } finally { if (had) Object.defineProperty(globalThis, 'document', had); else delete globalThis.document; }
    return { error, app, said: page.body.children.map((n) => n.textContent).join(' ') };
  };
  // An unreadable journal: not a space problem, and the page does not say it is.
  const bad = start({ ...SAMPLE_DESK, cos_semester_journal: JSON.stringify({ ...journal, cos_semester: 5 }) });
  assert.match(String(bad.error?.message), /could not be read/);
  assert.ok(/couldn’t finish an interrupted change/.test(bad.said) && !/free space/.test(bad.said), 'the page says what happened: ' + bad.said);
  // An unreadable desk-choice record: dropped, the app starts with its current values.
  const pick = start({ ...SAMPLE_DESK, cos_semester_pick: '{not json' });
  assert.equal(pick.error, null, 'the app starts');
  assert.ok(!pick.app.store.cos_semester_pick, 'the record is dropped');
  assert.equal(pick.app.store.cos_custom_tasks, SAMPLE_DESK.cos_custom_tasks, 'nothing else changed');
  // A readable record is restored, not dropped.
  const ok = start({ ...SAMPLE_DESK, cos_custom_tasks: '[]', cos_semester_pick: JSON.stringify({ ...journal, cos_custom_tasks: SAMPLE_DESK.cos_custom_tasks }) });
  assert.equal(ok.error, null);
  assert.equal(ok.app.store.cos_custom_tasks, SAMPLE_DESK.cos_custom_tasks, 'restored from the record');
  assert.ok(!ok.app.store.cos_semester_pick, 'then removed');
  pass('startup recovery that cannot run says why; an unreadable desk-choice record is dropped');
}
// 49. Review (Codex): room for the desk-choice record, but then not for the switch's
// own journal. The choice is put back and made once more without the record.
{
  const { L } = await stuckPC();
  L.eval(`globalThis.__tp4 = termPut; termPut = (k, v) => { if (k === KEY_TERM_JOURNAL && v !== null && localStorage.getItem('cos_semester_pick')) throw Object.assign(Error('full'), {name: 'QuotaExceededError'}); return globalThis.__tp4(k, v) }`);
  await L.termPick('account'); await settle();
  assert.equal(conflict(L), null, 'chosen on the second try');
  assert.ok(!L.store.cos_semester_pick, 'no record left');
  pass('when the record leaves no room for the switch, it is made again without it');
}
// 50. Review (Codex): the record leaves no room for the sync base (cos_semester_shared).
// The choice is made again without the record, and the base is saved. Both choices.
for (const side of ['account', 'device']) {
  const { L } = await stuckPC();
  L.eval(`globalThis.__sss2 = safeSetStorage; safeSetStorage = (k, v) => k === KEY_TERM_SHARED && v && localStorage.getItem('cos_semester_pick') ? false : globalThis.__sss2(k, v)`);
  globalThis.__toasts = [];
  await L.termPick(side);
  assert.ok(JSON.parse(L.store.cos_semester_shared || 'null')?.token, `${side}: the sync base is saved with the choice`);
  assert.equal(conflict(L), null, `${side}: chosen`);
  pass(`"${side === 'account' ? 'Your account' : 'This device'}": a sync base the record left no room for is saved on the second try`);
}
// 51. Review (Codex): a failed choice whose old journal cannot be removed locks the
// desk and keeps the record, so the next start puts everything back.
{
  const { L } = await stuckPC();
  const before = clone(L.store);
  L.eval(`globalThis.__tt5 = termTransaction; termTransaction = () => { throw Error('switch failed') };
    globalThis.__tp5 = termPut; termPut = (k, v) => { if (k === KEY_TERM_JOURNAL && v === null) throw Error('cannot remove'); return globalThis.__tp5(k, v) }`);
  await assert.rejects(L.termPick('device'));
  assert.ok(L.eval('termLocked'), 'locked');
  assert.ok(L.store.cos_semester_pick, 'the record is kept');
  const R = make(clone(L.store), '2026-11-10T10:01:00+05:30');
  eq(changedKeys(before, R.store), [], 'the next start puts everything back');
  pass('a failed choice that cannot clean up locks and is put back at the next start');
}
// 52. Review (Codex): the record leaves no room for the delivery queue (setDelivery's
// "Free up storage"). The choice is made again without the record. Both choices.
for (const side of ['account', 'device']) {
  const { L } = await stuckPC();
  L.eval(`globalThis.__sss3 = safeSetStorage; safeSetStorage = (k, v) => k === KEY_TERM_DELIVERY && v && localStorage.getItem('cos_semester_pick') ? false : globalThis.__sss3(k, v)`);
  await L.termPick(side);
  assert.equal(conflict(L), null, `${side}: chosen`);
  assert.ok(L.deliveryState()?.uid === 'A', `${side}: the queue is saved`);
  pass(`"${side === 'account' ? 'Your account' : 'This device'}": a queue the record left no room for is saved on the second try`);
}
// 53. Review (Codex): another tab starting while this one makes a desk choice sees a
// record under 2 seconds old and leaves it alone; a minute later it is put back.
{
  const { L } = await stuckPC();
  let mid = null;
  globalThis.__snap2 = () => { if (!mid && L.store.cos_semester_pick && L.store.cos_semester_delivery !== undefined) mid = clone(L.store); };
  L.eval("{ const set = localStorage.setItem.bind(localStorage); localStorage.setItem = (k, v) => { set(k, v); if (k === 'cos_semester') globalThis.__snap2(); }; }");
  const before = clone(L.store);
  await L.termPick('account');
  assert.ok(mid, 'caught mid-choice');
  const other = make(mid);   // the same moment
  assert.ok(other.store.cos_semester_pick, 'the other tab leaves a live choice alone');
  assert.ok(other.eval('termLocked'), 'and writes nothing meanwhile');
  assert.ok(other.timers.some((t) => t.ms === 2500 && /reload/.test(String(t.fn))), 'then starts again');
  eq(other.store.cos_semester, mid.cos_semester, 'and changes nothing');
  const later = make(mid, '2026-11-10T10:01:00+05:30');
  eq(changedKeys(before, later.store), [], 'a minute later it is a crash: put back');
  pass('a tab starting during another tab\'s desk choice leaves it alone');
}
// 54. Review (Codex): the switch fails and then storage cannot even be read: the desk
// locks (nothing more written), the record stays, and the next start puts it back.
{
  const { L } = await stuckPC();
  const before = clone(L.store);
  L.eval(`globalThis.__noRead = false; { const get = localStorage.getItem.bind(localStorage); localStorage.getItem = (k) => { if (globalThis.__noRead) throw Error('SecurityError'); return get(k); }; }
    termTransaction = () => { globalThis.__noRead = true; throw Error('switch failed') }`);
  await assert.rejects(L.termPick('device'));
  L.eval('globalThis.__noRead = false');
  assert.ok(L.eval('termLocked'), 'locked');
  assert.ok(L.store.cos_semester_pick, 'the record stays');
  const R = make(clone(L.store), '2026-11-10T10:01:00+05:30');
  eq(changedKeys(before, R.store), [], 'the next start puts everything back');
  pass('a rollback that cannot read storage locks and is finished at the next start');
}
// 55. Review (Codex): a tab already open when another tab starts a desk choice hears
// of it (storage event), writes nothing meanwhile, and starts again.
{
  const heard = [];
  const had = globalThis.addEventListener;
  globalThis.addEventListener = (type, fn) => { if (type === 'storage') heard.push(fn); };
  let open;
  try { open = make(SAMPLE_DESK); } finally { if (had) globalThis.addEventListener = had; else delete globalThis.addEventListener; }
  assert.ok(heard.length, 'it listens');
  heard.at(-1)({ key: 'cos_semester_pick', newValue: '{}' });
  assert.ok(open.eval('termLocked'), 'writes nothing meanwhile');
  assert.ok(open.timers.some((t) => t.ms === 2500 && /reload/.test(String(t.fn))), 'then starts again');
  pass('an open tab waits while another tab makes a desk choice');
}
// 56. Review (Codex): a clock set back after a crash (the record's time is ahead): the
// record is put back as after any crash, not waited on forever.
{
  const { L } = await stuckPC();
  const before = clone(L.store);
  let crash = null;
  globalThis.__snap3 = () => { if (!crash && L.store.cos_semester_pick) crash = clone(L.store); };
  L.eval("{ const set = localStorage.setItem.bind(localStorage); localStorage.setItem = (k, v) => { set(k, v); if (k === 'cos_semester') globalThis.__snap3(); }; }");
  await L.termPick('account');
  const R = make(crash, '2026-11-10T09:00:00+05:30');   // an hour earlier
  assert.ok(!R.eval('termLocked'), 'not waiting');
  eq(changedKeys(before, R.store), [], 'put back');
  pass('a clock set back does not stop a crashed choice from being put back');
}
// 57. Review (Codex): no room for the record, the switch fails, its own recovery locks,
// and putting a value back fails too: the full journal is still written, so the next
// start restores the desk as it was before the choice (not the switch's midpoint).
{
  const { P, L } = await stuckPC();
  addTaskTo(P, 'phone-task'); await P.sendSemester(); await settle(); await settle();
  const before = clone(L.store);
  L.eval(`globalThis.__tp6 = termPut; globalThis.__noTasks = false;
    termPut = (k, v) => { if (k === 'cos_semester_pick' && v !== null) throw Error('quota exceeded'); if (globalThis.__noTasks && k === 'cos_custom_tasks' && v !== null) throw Error('quota exceeded'); return globalThis.__tp6(k, v) };
    termTransaction = () => { termLocked = true; globalThis.__noTasks = true; throw Error('quota exceeded') }`);
  await assert.rejects(L.termPick('device'));
  assert.ok(L.store.cos_semester_journal, 'the full journal waits');
  const R = make(clone(L.store), '2026-11-10T10:01:00+05:30');
  eq(changedKeys(before, R.store), [], 'the next start puts everything back');
  pass('with no record and a locked inner recovery, the full journal still puts the desk back');
}
// 58. Review (Codex): the record cannot be written for a reason other than space: the
// choice stops before changing anything (no switch without its crash recovery).
{
  const { L } = await stuckPC();
  const before = clone(L.store);
  L.eval(`globalThis.__tp7 = termPut; termPut = (k, v) => { if (k === 'cos_semester_pick' && v !== null) throw Error('SecurityError'); return globalThis.__tp7(k, v) }`);
  await assert.rejects(L.termPick('account'), /SecurityError/);
  eq(changedKeys(before, L.store), [], 'nothing changed');
  pass('a record that cannot be written (not for space) stops the choice before any change');
}
// 59. Review (Codex): a record whose time is not text is unreadable: dropped, the app starts.
{
  const base = make(SAMPLE_DESK);
  const journal = Object.fromEntries(base.eval('termKeys').map((k) => [k, base.store[k] ?? null]));
  const R = make({ ...SAMPLE_DESK, cos_semester_pick: JSON.stringify({ ...journal, at: { toString: null } }) });
  assert.ok(!R.store.cos_semester_pick, 'dropped');
  pass('a record with an odd time is dropped and the app starts');
}
// 60. Review (Codex): choices are one at a time across tabs (Web Locks), when the browser has them.
{
  const { L } = await stuckPC();
  const names = [];
  const had = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { ...(globalThis.navigator || {}), locks: { request: (name, fn) => { names.push(name); return fn(); } } } });
  try { await L.termPick('account'); } finally { if (had) Object.defineProperty(globalThis, 'navigator', had); else delete globalThis.navigator; }
  eq(names, ['clarity-desk-choice'], 'the choice holds the lock');
  assert.equal(conflict(L), null, 'chosen');
  pass('a desk choice holds a lock shared by every tab');
}
console.log(`ALL ${count} PASS`);
process.exit(0);
