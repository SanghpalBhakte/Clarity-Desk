// An update copies the app files that did not change from the version already on the phone and
// downloads only the rest. A file is "the same" by its id in sw.js FILE_IDS (written by ship.mjs).
// A wrong answer here would leave a student on an old file, so every doubtful case downloads.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { readFileIds, withFileIds, withoutPins, wrongIds } from '../scripts/ship-files.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SW = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const SHIP = fs.readFileSync(path.join(ROOT, 'scripts/ship.mjs'), 'utf8');
const PIN = SW.match(/Clarity-Desk@([0-9a-f]{40})\/app/)[1];
const NEXT = 'b'.repeat(40);
const cdn = (sha, f) => `https://cdn.jsdelivr.net/gh/SanghpalBhakte/Clarity-Desk@${sha}/${f}`;

let failed = 0;
async function check(name, fn) {
  let r; try { r = await fn(); } catch (err) { r = err.stack; }
  if (r === true) console.log(`✓ ${name}`); else { failed++; console.log(`✗ [FAIL] ${name}: ${r}`); }
}

// One phone: its caches live on while different versions of sw.js run on it.
function phone() {
  const stores = new Map(), asked = [];
  let answer = (u) => new Response(`net ${u}`);
  const key = (r) => new URL(typeof r === 'string' ? r : r.url, 'https://app.test/').href;
  // A browser's Response remembers the address it came from, through clone() and the cache too.
  const from = (res, url) => { if (url) Object.defineProperty(res, 'url', { value: url }); return res; };
  const copyOf = (res) => res && from(res.clone(), res.url);
  const net = async (r) => { asked.push(key(r)); const res = await answer(key(r)); return res.type === 'error' ? res : from(res, key(r)); };
  const open = async (n) => {
    await new Promise((r) => setTimeout(r, 2));   // a real cache is never instant
    if (!stores.has(n)) stores.set(n, new Map());
    const s = stores.get(n);
    return {
      put: async (r, res) => { s.set(key(r), copyOf(res)); }, match: async (r) => copyOf(s.get(key(r))), keys: async () => [...s.keys()].map((url) => ({ url })),
      add: async (r) => { const res = await net(r); if (!res.ok) throw new Error('bad status'); s.set(key(r), res); }
    };
  };
  const caches = {
    open, keys: async () => [...stores.keys()], delete: async (n) => stores.delete(n),
    match: async (r, o = {}) => { for (const [n, s] of stores) if (!o.cacheName || o.cacheName === n) { const hit = s.get(key(r)); if (hit) return copyOf(hit); } return undefined; }
  };
  const run = (src) => {
    const on = {};
    const self = { addEventListener: (t, fn) => { on[t] = fn; }, registration: { scope: 'https://app.test/' }, clients: { claim() {} }, skipWaiting() {}, location: { origin: 'https://app.test' } };
    vm.runInNewContext(src, { self, caches, Response, URL, console, setTimeout, clearTimeout, Promise, fetch: net });
    const fire = async (t, extra = {}, read = null) => { const w = []; let out; on[t]({ waitUntil: (p) => w.push(p), respondWith: (p) => { out = p; }, ...extra }); if (read) out.then(read, () => {}); const res = await out; await Promise.all(w); return res; };
    return { install: () => fire('install'), activate: () => fire('activate'), get: (url, read) => fire('fetch', { request: { url, method: 'GET', mode: 'cors' } }, read) };
  };
  return { run, stores, asked, answer: (f) => { answer = f; } };
}
const nextVersion = (ids, sha = NEXT) => withFileIds(SW, ids).split(PIN).join(sha).replace(/clarity-desk-v\d+/, 'clarity-desk-v9999');
const saved = async (p, f, sha = NEXT) => { const r = p.stores.get('clarity-desk-v9999')?.get(cdn(sha, f)); return r ? r.clone().text() : 'not saved'; };
const appAsked = (p) => p.asked.filter((u) => u.includes('cdn.jsdelivr.net')).map((u) => u.split('/').pop()).sort().join();

const ids = readFileIds(SW);
const files = Object.keys(ids);

await check('sw.js has an id for every app file ship.mjs sends to jsDelivr', () => {
  const want = [...SHIP.match(/CDN_FILES = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]).sort().join();
  const bad = files.filter((f) => !/^[0-9a-f]{12}$/.test(ids[f]));
  return files.sort().join() === want && !bad.length ? true : `${files.join()} (bad: ${bad.join()})`;
});
await check('an update downloads only the file that changed, and saves the others under their new address', async () => {
  const p = phone(); const a = p.run(SW); await a.install(); await a.activate();
  p.asked.length = 0;
  const b = p.run(nextVersion({ ...ids, 'scanners.js': 'c'.repeat(12) })); await b.install(); await b.activate();
  if (appAsked(p) !== 'scanners.js') return `downloaded ${appAsked(p)}`;
  if (await saved(p, 'app.min.js') !== `net ${cdn(PIN, 'app.min.js')}`) return await saved(p, 'app.min.js');
  return await saved(p, 'scanners.js') === `net ${cdn(NEXT, 'scanners.js')}` ? true : await saved(p, 'scanners.js');
});
await check('a copied file forgets its old address (app.js finds its helper files from it) and keeps its type', async () => {
  const p = phone(); p.answer((u) => new Response(`net ${u}`, { headers: { 'Content-Type': 'text/javascript' } }));
  await p.run(SW).install(); await p.run(nextVersion(ids)).install();
  const bad = files.map((f) => f.replace(/^(app|style)\./, '$1.min.')).filter((f) => {
    const r = p.stores.get('clarity-desk-v9999').get(cdn(NEXT, f));
    return !r || r.url || r.status !== 200 || r.headers.get('Content-Type') !== 'text/javascript';
  });
  return bad.length ? `wrong for ${bad.join()}` : true;
});
await check('the update after that still copies (the note is carried on)', async () => {
  const p = phone(); const a = p.run(SW); await a.install(); await a.activate();
  const b = p.run(nextVersion(ids, NEXT).replace('v9999', 'v9998')); await b.install(); await b.activate();
  p.asked.length = 0;
  await p.run(nextVersion(ids, 'd'.repeat(40))).install();
  return appAsked(p) === '' ? true : `downloaded ${appAsked(p)}`;
});
await check('a changed app.js is downloaded, not copied', async () => {
  const p = phone(); await p.run(SW).install(); p.asked.length = 0;
  await p.run(nextVersion({ ...ids, 'app.js': 'c'.repeat(12) })).install();
  return appAsked(p) === 'app.min.js' ? true : `downloaded ${appAsked(p)}`;
});
await check('a version without a note (every one before this) downloads everything', async () => {
  const p = phone(); p.stores.set('clarity-desk-v300', new Map([[cdn(PIN, 'app.min.js'), new Response('old app')]]));
  await p.run(nextVersion(ids)).install();
  return p.asked.filter((u) => u.includes('jsdelivr')).length === files.length ? true : `downloaded ${appAsked(p)}`;
});
await check('a file missing from the old copy is downloaded', async () => {
  const p = phone(); await p.run(SW).install();
  [...p.stores.values()][0].delete(cdn(PIN, 'app.min.js')); p.asked.length = 0;
  await p.run(nextVersion(ids)).install();
  return appAsked(p) === 'app.min.js' ? true : `downloaded ${appAsked(p)}`;
});
await check('a damaged note downloads everything and still installs', async () => {
  const p = phone(); await p.run(SW).install();
  const s = [...p.stores.values()][0]; for (const k of s.keys()) if (k.endsWith('app-files.json')) s.set(k, new Response('{oops'));
  p.asked.length = 0; await p.run(nextVersion(ids)).install();
  return p.asked.filter((u) => u.includes('jsdelivr')).length === files.length ? true : `downloaded ${appAsked(p)}`;
});
await check('a pinned file opens from the saved copy with no network at all', async () => {
  const p = phone(); const a = p.run(SW); await a.install(); p.asked.length = 0;
  p.answer(() => new Promise(() => {}));   // the network never answers
  const t = Date.now(); const r = await a.get(cdn(PIN, 'app.min.js'));
  return await r.text() === `net ${cdn(PIN, 'app.min.js')}` && !p.asked.length && Date.now() - t < 500 ? true : `asked ${p.asked.length}, ${Date.now() - t} ms`;
});
await check('a pinned file not saved yet is fetched and saved; a failed answer is not saved', async () => {
  const p = phone(); const a = p.run(SW), u = cdn(NEXT, 'deadline-import-worker.js');
  p.answer(() => new Response('no', { status: 404 }));
  if ((await a.get(u)).status !== 404) return 'the 404 should reach the page';
  p.answer(() => new Response('worker'));
  if (await (await a.get(u)).text() !== 'worker') return 'the 404 was saved';
  p.answer(() => Promise.reject(new Error('offline')));
  if (await (await a.get(u)).text() !== 'worker') return 'not saved after a good answer';
  return (await a.get(cdn(NEXT, 'other.js'))).type === 'error' ? true : 'offline without a copy should be an error, so the page uses its fallback';
});
await check('a file the page reads at once is still saved', async () => {
  const p = phone(); const a = p.run(SW), u = cdn(NEXT, 'deadline-import-worker.js');
  p.answer(() => new Response('worker'));
  await a.get(u, (res) => res.text());
  p.answer(() => Promise.reject(new Error('offline')));
  const again = await a.get(u);
  return again.type !== 'error' && await again.text() === 'worker' ? true : 'not saved';
});
await check('ship: ids are written, read back, and ignored when a commit only moves the address', () => {
  const out = withFileIds(SW, { ...ids, 'app.js': 'c'.repeat(12) });
  if (readFileIds(out)['app.js'] !== 'c'.repeat(12)) return 'not written';
  if (withoutPins(out.split(PIN).join(NEXT)) !== withoutPins(SW)) return 'an address-only commit looks like a real change';
  return withoutPins(SW.replace('NETWORK_WAIT_MS = 3000', 'NETWORK_WAIT_MS = 1')) !== withoutPins(SW) ? true : 'a real change is ignored';
});
await check('ship: a wrong or missing id is named', () => {
  const real = (f) => (f === 'app.js' ? 'e'.repeat(40) : `${ids[f]}0000`);
  const w = wrongIds(SW, files, real), none = wrongIds(SW, files, (f) => `${ids[f]}0000`), gone = wrongIds(SW, [...files, 'new.js'], (f) => `${ids[f] || 'f'.repeat(12)}0000`);
  return w.join() === 'app.js' && none.length === 0 && gone.join() === 'new.js' ? true : `${w} | ${none} | ${gone}`;
});

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log('All update reuse checks passed.');
