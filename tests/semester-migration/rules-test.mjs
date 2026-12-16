// Emulator only: project demo-clarity-verification, 127.0.0.1 ports 19099/18080.
// Checks the rules in firestore.rules for the semester switch and the original backup (plan scenarios 19, 20).
const P = 'demo-clarity-verification';
const DOCS = `http://127.0.0.1:18080/v1/projects/${P}/databases/(default)/documents`;
let fails = 0;
const check = (ok, name, info = '') => { if (!ok) fails++; console.log(ok ? 'PASS' : 'FAIL', name, info ? '· ' + info : ''); };

async function account(email) {
  const r = await fetch('http://127.0.0.1:19099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo', {
    method: 'POST', headers: {'content-type': 'application/json'},
    body: JSON.stringify({email, password: 'demo-pass-123', returnSecureToken: true})
  });
  const j = await r.json(); if (!j.idToken) throw Error('sign-up failed');
  return {uid: j.localId, token: j.idToken};
}
const value = v => typeof v === 'boolean' ? {booleanValue: v} : Array.isArray(v) ? {arrayValue: {values: v.map(value)}} : {stringValue: String(v)};
const fields = o => ({fields: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, value(v)]))});
async function call(token, method, path, body, query = '') {
  const r = await fetch(`${DOCS}/${path}${query}`, {
    method, headers: {'content-type': 'application/json', ...(token ? {authorization: `Bearer ${token}`} : {})},
    body: body ? JSON.stringify(fields(body)) : undefined
  });
  return r.status;
}
const allowed = s => s === 200, denied = s => s === 403;
// "Bearer owner" is the emulator's admin bypass, standing in for the Firebase console.
const ADMIN = 'owner';
// Create only (fails if the doc exists), as a transaction create would.
const create = (t, coll, id, body) => call(t, 'POST', coll, body, `?documentId=${id}`);

const a = await account('rules-a@example.test'), b = await account('rules-b@example.test');
const sw = `semesterSwitch/${a.uid}`;

check(allowed(await call(ADMIN, 'PATCH', sw, {on: true})), 'console can set the switch');
check(allowed(await call(a.token, 'GET', sw)), 'account reads its own switch');
check(denied(await call(a.token, 'PATCH', sw, {on: false})), 'account cannot change its own switch');
check(denied(await call(a.token, 'DELETE', sw)), 'account cannot delete its own switch');
check(denied(await create(a.token, 'semesterSwitch', b.uid, {on: true})), 'account cannot create a switch for another account');
check(denied(await call(b.token, 'GET', sw)), 'another account cannot read the switch');
{ const s = await call('', 'GET', sw); check(denied(s), 'signed-out read is refused', String(s)); }
check(allowed(await call(ADMIN, 'PATCH', 'semesterSwitch/all', {on: true})), 'console can set the switch for everyone');
check(allowed(await call(a.token, 'GET', 'semesterSwitch/all')) && allowed(await call(b.token, 'GET', 'semesterSwitch/all')), 'every account reads the switch for everyone');
check(denied(await call(a.token, 'PATCH', 'semesterSwitch/all', {on: false})), 'account cannot change the switch for everyone');
{ const s = await call('', 'GET', 'semesterSwitch/all'); check(denied(s), 'signed-out read of the switch for everyone is refused', String(s)); }

check(allowed(await call(a.token, 'PATCH', `users/${a.uid}`, {name: 'desk'})), 'account writes its own desk');
check(allowed(await call(a.token, 'PATCH', `users/${a.uid}/vault/x`, {name: 'link'})), 'account writes its own other folders');
check(denied(await call(b.token, 'GET', `users/${a.uid}`)), 'another account cannot read the desk');
check(denied(await call(b.token, 'PATCH', `users/${a.uid}`, {name: 'x'})), 'another account cannot write the desk');

const sem = `users/${a.uid}/semesterV1`;
check(allowed(await create(a.token, sem, 'legacyOriginal', {root: 'first'})), 'original backup can be created');
{ const s = await create(a.token, sem, 'legacyOriginal', {root: 'second'}); check(denied(s) || s === 409, 'original backup cannot be created twice', String(s)); }
check((await (await fetch(`${DOCS}/${sem}/legacyOriginal`, {headers: {authorization: `Bearer ${a.token}`}})).json()).fields?.root?.stringValue === 'first', 'original backup keeps its first contents');
check(denied(await call(a.token, 'PATCH', `${sem}/legacyOriginal`, {root: 'changed'})), 'original backup cannot be changed');
check(denied(await call(a.token, 'DELETE', `${sem}/legacyOriginal`)), 'original backup cannot be deleted');
check(allowed(await call(a.token, 'GET', `${sem}/legacyOriginal`)), 'original backup can be read');
check(allowed(await create(a.token, sem, 'active', {term: 't1'})), 'active semester can be created');
check(allowed(await call(a.token, 'PATCH', `${sem}/active`, {term: 't1', retired: true})), 'active semester can be updated');
// A revision chosen on one device (termPick) carries a list of pick ids: the rules take any fields.
check(allowed(await call(a.token, 'PATCH', `${sem}/active`, {term: 't1', picks: ['ab'.repeat(16)]})), 'active semester takes the picks list');
check(allowed(await call(a.token, 'PATCH', `${sem}/legacyBridge`, {x: '1'})), 'bridge can be written');
check(denied(await call(b.token, 'GET', `${sem}/active`)), 'another account cannot read the semester');
check(denied(await call(b.token, 'PATCH', `${sem}/active`, {term: 'x'})), 'another account cannot write the semester');
check(denied(await call(a.token, 'PATCH', `${sem}/active/deeper/x`, {x: '1'})), 'nothing below the semester docs');
check(denied(await call(a.token, 'PATCH', `other/${a.uid}`, {x: '1'})), 'unlisted paths stay closed');

console.log(fails ? `FAILED ${fails}` : 'ALL PASS');
process.exit(fails ? 1 : 0);
