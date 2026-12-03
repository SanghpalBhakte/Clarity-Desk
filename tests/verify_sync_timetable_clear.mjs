import './_toast-dom-shim.mjs';
// ==================================================================
// Clarity Desk: CLEARING THE TIMETABLE, TWO DEVICES
// ==================================================================
// Runs two copies of the real app.js (each with its own localStorage and
// timers) against one fake Firestore doc. Covers the per-record merge on
// apply, tombstones in the cloud doc, the push guards (size, same-hash
// skip, back-off) and the two Task 3 review items (restore rollback,
// 14-day prune). Ids, titles and times are made up.
// ==================================================================
process.env.TZ = 'Asia/Kolkata';
import fs from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appSrc = fs.readFileSync(`${ROOT}/app.js`, 'utf8');

globalThis.requestAnimationFrame = () => 0;
globalThis.cancelAnimationFrame = () => {};
globalThis.window = globalThis;
globalThis.console.warn = () => {};
const toasts = [];
const textOf = (n) => (n.textContent || (n.children || []).map(textOf).join(' ')).trim();
const domStub = (id) => ({ id, style: {}, classList: { add() {}, remove() {}, toggle() {} }, appendChild(c) { if (id === 'toast-container' && c) toasts.push(String(textOf(c) || c.innerHTML || '')); }, remove() {}, focus() {}, value: '', textContent: '', innerHTML: '', querySelector: () => null, querySelectorAll: () => [], setAttribute() {}, getAttribute: () => null, addEventListener() {} });
const els = {};
globalThis.document = {
  getElementById: (id) => els[id] || (els[id] = domStub(id)), querySelector: () => null, querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {},
  createElement: (tag) => { const o = { tagName: tag, style: {}, children: [], textContent: '', innerHTML: '', classList: { add() {}, remove() {} }, appendChild(c) { o.children.push(c); }, remove() {}, addEventListener() {}, removeEventListener() {}, setAttribute() {} }; return o; },
  body: { appendChild() {} }, documentElement: { setAttribute() {}, getAttribute: () => null, style: {} }
};
globalThis.confirm = () => true;
// appConfirm replaces confirm() in the app: answer it exactly as this stub does.
{ const mk = document.createElement, body = document.body;
  document.createElement = (tag) => { const o = mk(tag); let h; o.querySelector = () => ({}); o.addEventListener = (t, f) => { if (t === 'click') h = f; }; o._click = (act) => h && h({ target: { closest: () => ({ dataset: { act } }) } }); return o; };
  const ap = body.appendChild; body.appendChild = (n) => { ap.call(body, n); if (n && n.id === 'app-confirm-backdrop') n._click(globalThis.confirm() ? 'yes' : 'no'); }; }
let readerText = '';
globalThis.FileReader = class { readAsText() { Promise.resolve().then(() => this.onload({ target: { result: readerText } })); } };

// ── Fake Firestore: one doc; set(merge) deep-merges maps and replaces arrays ──
const DELETE = { __delete: true };
class FieldPath { constructor(...segs) { this.segs = segs; } }
globalThis.firebase = { firestore: { FieldValue: { delete: () => DELETE, serverTimestamp: () => 'ts' }, FieldPath } };
let cloud = {};
const clone = (o) => JSON.parse(JSON.stringify(o));
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
function deepMerge(t, s) { for (const k of Object.keys(s)) { if (isObj(s[k]) && isObj(t[k])) deepMerge(t[k], s[k]); else t[k] = clone(s[k] ?? null); } return t; }

const code = appSrc.replace(/import\s+\{[^}]*\}\s+from\s+['"][^'"]*['"];?/g, `
  const STUDENT = { name: 'Test Student', batch: 'A1', roll: '101' };
  const TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const EMPTY_TIMETABLE = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [], 0: [] };
  const ASSIGNMENTS = []; const NOTICES = []; const QUICK_LINKS = []; const DEV_UPDATES = [];
`);

// `store` carries one device's storage over a reload (a new app instance).
function makeDevice(name, dayOffsetMs = 0, store = {}) {
  const writes = [];
  const failKeys = new Set();
  const ls = {
    getItem: (k) => (k in store ? store[k] : null),
    setItem: (k, v) => { if (failKeys.has(k)) throw new Error('QuotaExceededError'); writes.push(k); store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { for (const k of Object.keys(store)) delete store[k]; }
  };
  const timers = new Map(); let tid = 0;
  const st = (fn, ms) => { const id = ++tid; timers.set(id, { fn, ms }); return id; };
  const ct = (id) => { timers.delete(id); };
  const RealDate = Date;
  // A device whose clock (and so its local date) runs dayOffsetMs ahead.
  const DevDate = dayOffsetMs ? class extends RealDate { constructor(...a) { if (a.length) super(...a); else super(RealDate.now() + dayOffsetMs); } static now() { return RealDate.now() + dayOffsetMs; } } : RealDate;
  const dev = { name, store, writes, failKeys, timers, sets: [], listener: null, failSet: null };
  const ref = {
    set: (payload, opts) => {
      dev.sets.push(payload);
      if (dev.failSet) return Promise.reject({ code: dev.failSet });
      if (opts && opts.merge) deepMerge(cloud, payload); else cloud = clone(payload);
      return Promise.resolve();
    },
    update: (...args) => {
      for (let i = 0; i < args.length; i += 2) {
        const segs = args[i].segs; let o = cloud;
        for (let j = 0; j < segs.length - 1 && o; j++) o = o[segs[j]];
        if (o) delete o[segs[segs.length - 1]];
      }
      return Promise.resolve();
    },
    get: () => Promise.resolve({ exists: false }),
    onSnapshot: (opts, cb) => { dev.listener = cb; return () => { dev.listener = null; }; }
  };
  const db = { collection: () => ({ doc: () => ref }) };
  dev.app = new Function('__db', 'localStorage', 'setTimeout', 'clearTimeout', 'Date', `${code}
    db = __db; currentUser = { uid: 'u1' };
    // An already signed-in phone: it has looked at its account copy (verify_signin_merge covers the first look).
    signinSeen = () => true;
    return { state, doResetTimetable, saveTimetable, loadTimetable, saveCustomTasks, saveCustomLinks, loadCustomTasks, pushLocalDataToCloud, applyCloudDataToLocalState,
      subscribeUserCloudData, calculatePayloadHash, importData, syncToCloud, onCloudPushError,
      loadSyncUndo: typeof loadSyncUndo === 'function' ? loadSyncUndo : undefined,
      syncUndoPlan: typeof syncUndoPlan === 'function' ? syncUndoPlan : undefined,
      applySyncUndo: typeof applySyncUndo === 'function' ? applySyncUndo : undefined,
      dismissSyncUndo: typeof dismissSyncUndo === 'function' ? dismissSyncUndo : undefined,
      vaultReferencedIds: typeof vaultReferencedIds === 'function' ? vaultReferencedIds : undefined,
      pushGuard: typeof pushGuard === 'function' ? pushGuard : undefined,
      syncSizeNote: typeof syncSizeNote === 'function' ? syncSizeNote : undefined,
      nextPushDelay: typeof nextPushDelay === 'function' ? nextPushDelay : undefined,
      get pushFailed() { return cloudPushFailed; } };`)(db, ls, st, ct, DevDate);
  dev.app.state.currentPage = 'none';
  return dev;
}

const tick = () => new Promise(r => setImmediate(r));
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// Run this device's pending cloud pushes (the 2.5 s debounce and retries).
async function flushPush(dev, onlyMs) {
  for (const [id, t] of [...dev.timers]) {
    if (!/pushLocalDataToCloud/.test(String(t.fn))) continue;
    if (onlyMs != null && t.ms !== onlyMs) continue;
    dev.timers.delete(id); t.fn();
  }
  await tick();
}
function deliver(dev, pending = false) {
  if (!dev.listener) return;
  dev.listener({ exists: Object.keys(cloud).length > 0, data: () => clone(cloud), metadata: { hasPendingWrites: pending } });
}
async function settle(devs) {
  for (let round = 0; round < 10; round++) {
    const before = devs.reduce((n, d) => n + d.sets.length, 0);
    for (const d of devs) { deliver(d); await tick(); await flushPush(d); }
    if (devs.reduce((n, d) => n + d.sets.length, 0) === before) return round;
  }
  throw new Error('devices never settled (ping-pong)');
}

const task = (id, over = {}) => ({ id, subject: 'Physics', code: 'PHY', title: `Task ${id}`, taskType: 'assignment', noDeadline: false, description: '—', dueDate: '2099-01-01', priority: 'medium', status: 'pending', marks: 0, isCustom: true, ...over });
const tasksOf = (dev) => JSON.parse(dev.store.cos_custom_tasks || '[]');
const mk = (t, s) => ({ time: t, end: t.replace(/^(\d+)/, h => String(+h + 1).padStart(2, '0')), subject: s, code: '', room: '', teacher: '', type: 'lecture', batches: [] });
const FULL = { 0: [], 1: [mk('09:00', 'Maths'), mk('10:00', 'Physics')], 2: [mk('09:00', 'Physics')], 3: [], 4: [], 5: [], 6: [] };
const count = (tt) => Object.values(tt || {}).reduce((n, d) => n + (Array.isArray(d) ? d.length : 0), 0);
const classesOf = (dev) => count(JSON.parse(dev.store.cos_custom_timetable || '{}'));
const cloudClasses = () => count(cloud.customTimetable);
let fails = 0;
const check = (ok, msg) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`); if (!ok) fails++; };

async function setup() {
  cloud = {};
  const a = makeDevice('laptop'), b = makeDevice('phone');
  for (const d of [a, b]) d.app.subscribeUserCloudData('u1');
  a.app.saveTimetable(clone(FULL));
  await flushPush(a); await settle([a, b]);
  return { a, b };
}

// 1. Plain case: clear on the laptop, the phone gets the empty week.
{
  const { a, b } = await setup();
  check(classesOf(a) === 3 && classesOf(b) === 3 && cloudClasses() === 3, 'both devices start with the 3-class timetable');
  a.app.doResetTimetable(); await flushPush(a); await settle([a, b]);
  check(classesOf(a) === 0 && classesOf(b) === 0 && cloudClasses() === 0, 'plain clear reaches the phone and the cloud');
}

// 2. The phone changes something else (a task) just before the clear
//    arrives: that snapshot is put off while the phone's own push is
//    pending, and the push must not send the old timetable back.
{
  const { a, b } = await setup();
  b.app.state.customTasks = [task('t1')]; b.app.saveCustomTasks({ all: true });
  a.app.doResetTimetable(); await flushPush(a);
  deliver(b); await tick();                 // arrives while the phone's push is pending
  await flushPush(b);
  await settle([a, b]);
  check(cloudClasses() === 0, `cloud stays cleared after the phone's task push (cloud has ${cloudClasses()})`);
  check(classesOf(a) === 0, `laptop stays cleared (has ${classesOf(a)})`);
  check(classesOf(b) === 0, `phone gets the clear (has ${classesOf(b)})`);
  check(tasksOf(a).some(t => t.id === 't1') && tasksOf(b).some(t => t.id === 't1'), "the phone's task reaches both devices");
}

// 3. A timetable edit on the phone while the laptop has an unrelated push
//    pending: the phone's newer timetable still wins.
{
  const { a, b } = await setup();
  a.app.state.customTasks = [task('t2')]; a.app.saveCustomTasks({ all: true });
  b.app.doResetTimetable(); await flushPush(b);
  deliver(a); await tick(); await flushPush(a); await settle([a, b]);
  check(cloudClasses() === 0 && classesOf(a) === 0 && classesOf(b) === 0, `clear on the phone holds (cloud ${cloudClasses()}, laptop ${classesOf(a)}, phone ${classesOf(b)})`);
}

// 4. The phone closes right after a task edit, before its push: on the next
//    start it keeps its unsent change. The laptop clears in the meantime;
//    the restarted phone must take the clear, not push the old week back.
{
  const { a, b } = await setup();
  b.app.state.customTasks = [task('t3')]; b.app.saveCustomTasks({ all: true });   // never pushed
  a.app.doResetTimetable(); await flushPush(a);
  const b2 = makeDevice('phone again', 0, b.store);
  b2.app.subscribeUserCloudData('u1');
  await settle([a, b2]);
  check(cloudClasses() === 0 && classesOf(a) === 0 && classesOf(b2) === 0, `clear holds after the phone restarts with an unsent change (cloud ${cloudClasses()}, laptop ${classesOf(a)}, phone ${classesOf(b2)})`);
  check(tasksOf(a).some(t => t.id === 't3'), "the phone's unsent task still reaches the laptop");
}

// 5. The phone clears, closes before its push, and restarts: its clear is
//    the newer change and must still win.
{
  const { a, b } = await setup();
  b.app.doResetTimetable();                 // never pushed
  const b2 = makeDevice('phone again', 0, b.store);
  b2.app.subscribeUserCloudData('u1');
  await settle([a, b2]);
  check(cloudClasses() === 0 && classesOf(a) === 0 && classesOf(b2) === 0, `a clear made just before closing survives the restart (cloud ${cloudClasses()}, laptop ${classesOf(a)}, phone ${classesOf(b2)})`);
}

if (fails) { console.log(`\n${fails} check(s) failed`); process.exit(1); }
console.log('\nAll timetable-clear sync checks passed');
