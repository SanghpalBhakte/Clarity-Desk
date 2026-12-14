// The semester flow for everyone: on by itself for a phone that never used an
// account, and for an account through semesterSwitch/{uid} or, without one,
// semesterSwitch/all. An account phone never loses its old sync by accident.
import assert from 'node:assert/strict';
import { loadApp } from '../app-loader.mjs';
import { SAMPLE_DESK } from '../sample-desk.mjs';

const names = ['semesterLocal', 'semesterSwitchOn', 'termNeedsChoice', 'readSemesterSwitch', 'applySemesterSwitch', 'pushLocalDataToCloud', 'termStart', 'carryClassIds', 'termMeta', 'getOverallAttendance'];
let count = 0;
const pass = (x) => console.log(++count, 'PASS', x);
const phone = (store = {}, deviceOnly = true) => {
  const a = loadApp(names, { store: structuredClone(store), deviceOnly });
  a.eval("state.currentPage='none';renderPage=()=>{}");
  return a;
};

// Phones that never used an account.
assert.equal(phone().semesterLocal(), true);
assert.equal(phone().termNeedsChoice(), false);
pass('new phone: flow on, but no question on an empty desk');
assert.equal(phone(SAMPLE_DESK).termNeedsChoice(), true);
pass('phone with old marks and a timetable: the question shows on the next save');

// Any sign that an account ever synced here keeps the old path, also while sign-in loads.
for (const [k, v] of [['cos_cloud_signed_in', 'true'], ['cos_sync_last_pushed', '{"at":1}'], ['cos_signin_seen', '[]']]) {
  assert.equal(phone({ ...SAMPLE_DESK, [k]: v }).semesterLocal(), false, k);
}
pass('phone that ever signed in or synced stays on the old path until its switch says on');
{ const a = phone(SAMPLE_DESK); a.eval("currentUser={uid:'A'}"); assert.equal(a.semesterLocal(), false); }
pass('signed-in account with no switch stays on the old path');

// What the server says.
const client = (docs, deny = []) => {
  let reads = 0;
  return {
    reads: () => reads,
    collection: () => ({ doc: (id) => ({ get: async () => {
      reads++;
      if (deny.includes(id)) throw Object.assign(Error('denied'), { code: deny.offline ? 'unavailable' : 'permission-denied' });
      return { exists: id in docs, data: () => docs[id] };
    } }) })
  };
};
const app = phone();
assert.equal(await app.readSemesterSwitch(client({}), 'A'), false);
assert.equal(await app.readSemesterSwitch(client({ all: { on: true } }), 'A'), true);
assert.equal(await app.readSemesterSwitch(client({ A: { on: false }, all: { on: true } }), 'A'), false);
assert.equal(await app.readSemesterSwitch(client({ A: { on: true } }), 'A'), true);
pass('own switch wins; without one the switch for everyone decides; nothing set is off');
assert.equal(await app.readSemesterSwitch(client({ A: { on: true } }, ['all']), 'A'), true);
assert.equal(await app.readSemesterSwitch(client({}, ['all']), 'A'), false);
pass('before the new rules are live, accounts without their own switch stay off');
{ const deny = ['A', 'all']; deny.offline = true; assert.equal(await app.readSemesterSwitch(client({}, deny), 'A'), null); }
pass('offline: cannot tell, so nothing changes');
{
  let inFlight = 0, most = 0;
  const slow = { collection: () => ({ doc: () => ({ get: async () => { most = Math.max(most, ++inFlight); await new Promise(r => setTimeout(r, 5)); inFlight--; return { exists: false }; } }) }) };
  await app.readSemesterSwitch(slow, 'A'); assert.equal(most, 2);
}
pass('both switches are read at the same time, one round trip');

// Signing in after using the flow on the device keeps the old sync writing.
{
  const writes = [];
  const ref = (path) => ({ path, collection: (k) => ref(`${path}/${k}`), doc: (k) => ref(`${path}/${k}`), set: async () => writes.push(path), update: async () => writes.push(path), get: async () => ({ exists: false, data: () => ({}) }) });
  globalThis.__fakeDb = { collection: (k) => ref(k), batch: () => ({ set: (r) => writes.push(r.path), update: (r) => writes.push(r.path), commit: async () => {} }) };
  globalThis.firebase = { firestore: { FieldValue: { delete: () => null, serverTimestamp: () => 'ts', arrayUnion: (...x) => x }, FieldPath: class {} } };
  const a = phone(SAMPLE_DESK);
  const rows = structuredClone(JSON.parse(SAMPLE_DESK.cos_custom_timetable));
  a.carryClassIds(rows, null); a.termStart(rows, 'A2');
  assert.ok(a.termMeta()); assert.equal(a.getOverallAttendance().total, 0);
  a.eval("db=globalThis.__fakeDb;currentUser={uid:'A'};signinSeen=()=>true;signinHeld=()=>false;localStorage.setItem('cos_cloud_signed_in','true')");
  assert.equal(a.semesterLocal(), false);
  a.pushLocalDataToCloud('A'); await new Promise(r => setTimeout(r, 0));
  assert.ok(writes.includes('users/A'), 'writes=' + writes.length);
  pass('new semester started on the device, then signed in: the account sync still writes');

  // The switch for everyone turns this account on at its next start.
  await a.applySemesterSwitch(client({}), 'A', true);
  assert.equal(a.semesterSwitchOn('A'), true);
  pass('switch for everyone on: this account moves to the semester sync');
}
console.log('DONE', count);
