import { test, expect, type Page, type Request } from '@playwright/test';
import http from 'http';
import { compatTests, probeResponse } from './semester-migration/compat';
import type { AddressInfo } from 'net';

// #496: after an update from version N to N+1, only the N+1 cache is left.
// Browsers fetch a worker's script outside Playwright's routing, so a small
// proxy in front of the test server hands out the next version's sw.js.
let server: http.Server;
let base = '';
let next = false;
// #598: serve the next version without its own skipWaiting(), so it stays
// waiting the way Chrome sometimes leaves it.
let hold = false;
let N = 0;
// #598: a test-only watcher put in front of each sw.js this proxy serves. It notes
// every respondWith / waitUntil promise still unsettled and any rejection, so a
// stall (rare: 2 in ~320 runs) says what it was waiting on. Read by explainStall.
const WATCH = `
const __open = new Map(); let __n = 0; self.__notes = [];
const __at = () => ' @' + Math.round(performance.now()) + 'ms';
const __path = (u) => u.replace(/^https?:..[^/]+/, '');
self.__unsettled = () => [...__open.values()];
self.addEventListener('unhandledrejection', (e) => self.__notes.push('unhandled ' + e.reason + __at()));
const __watch = (label, p) => {
  const k = ++__n; __open.set(k, label + __at());
  Promise.resolve(p).then(() => __open.delete(k), (err) => { __open.delete(k); self.__notes.push('rejected ' + label + ' ' + err + __at()); });
  return p;
};
const __respond = FetchEvent.prototype.respondWith;
FetchEvent.prototype.respondWith = function (p) { return __respond.call(this, __watch('respond ' + this.request.mode + ' ' + __path(this.request.url), p)); };
const __wait = ExtendableEvent.prototype.waitUntil;
ExtendableEvent.prototype.waitUntil = function (p) { return __wait.call(this, __watch('wait ' + (this.request ? __path(this.request.url) : this.type), p)); };
`;

test.beforeAll(async ({ baseURL }) => {
  const sw = await (await fetch(`${baseURL}/sw.js`)).text();
  N = Number(sw.match(/clarity-desk-v(\d+)/)![1]);
  server = http.createServer(async (req, res) => {
    const up = await fetch(`${baseURL}${req.url}`);
    let body: Buffer | string = Buffer.from(await up.arrayBuffer());
    if (req.url!.split('?')[0] === '/sw.js' && next) {
      body = sw.replace(`clarity-desk-v${N}`, `clarity-desk-v${N + 1}`);
      if (hold) body = body.replace('\n  self.skipWaiting();\n', '\n');
    }
    if (req.url!.split('?')[0] === '/sw.js') body = WATCH + body;
    if (process.env.CD_COMPAT_PROBE === '1') body = probeResponse(req.url!.split('?')[0], body);
    res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') || '', 'Cache-Control': 'no-store' });
    res.end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => { server?.close(); });

// Prints, on a stall only, what the page and each service worker were still waiting on.
async function explainStall(page: Page, open: Set<string>) {
  const first = (e: unknown) => String(e).split('\n')[0];
  // A page stuck loading never answers evaluate(): give each question 3 s.
  const ask = <T,>(p: Promise<T>) => Promise.race([p.catch(first), new Promise<string>((r) => setTimeout(() => r('no answer in 3 s'), 3000))]);
  console.error('Stall: page requests not finished:', JSON.stringify([...open]));
  // The workers first: they answer even when the page does not.
  for (const w of page.context().serviceWorkers()) {
    console.error('Stall: worker:', JSON.stringify(await ask(w.evaluate(() => ({
      state: (self as any).serviceWorker?.state, cache: (globalThis as any).eval('CACHE_NAME'),
      unsettled: (self as any).__unsettled?.(), notes: (self as any).__notes, aliveMs: Math.round(performance.now()),
    })))));
  }
  console.error('Stall: page readyState:', await ask(page.evaluate(() => document.readyState)));
  console.error('Stall: registration:', JSON.stringify(await ask(page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => ({
    installing: r?.installing?.state, waiting: r?.waiting?.state, active: r?.active?.state, controlled: !!navigator.serviceWorker.controller,
  }))))));
}

const activated = () => navigator.serviceWorker.getRegistration().then(async (reg) => {
  // Right after the first load the registration can exist before any worker
  // does (1 in 80 runs under load): wait for one then.
  if (!reg || !(reg.installing || reg.waiting || reg.active)) reg = await navigator.serviceWorker.ready;
  const w = reg.installing || reg.waiting || reg.active!;
  if (w.state !== 'activated') await new Promise((r) => w.addEventListener('statechange', () => w.state === 'activated' && r(0)));
});
// true when the page has loaded and the new version is in charge within ms.
const settles = (p: Page, ms: number) => Promise.race([
  p.waitForLoadState('load').then(() => p.evaluate(activated)).then(() => true, () => false),
  new Promise<false>((r) => setTimeout(() => r(false), ms)),
]);

for (const busy of [false, true]) test(`an update leaves only the new version's cache${busy ? ' (page reloading meanwhile)' : ''}`, async ({ page }) => {
  if (busy) test.setTimeout(120000);
  next = false;
  hold = false;
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(activated);
  await page.reload({ waitUntil: 'load' });
  expect(await page.evaluate(() => caches.keys())).toEqual([`clarity-desk-v${N}`]);

  const open = new Set<string>();   // the page's requests not yet finished, for explainStall
  const key = (r: Request) => r.url().replace(base, '') + ' ' + r.resourceType();
  page.on('request', (r) => open.add(key(r)));
  page.on('requestfinished', (r) => open.delete(key(r)));
  page.on('requestfailed', (r) => open.delete(key(r)));
  next = true;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => { void reg!.update(); }));
  // The old worker is still answering the page's requests while the new one
  // installs: its late saves must not bring the old cache back. A reload cut
  // short by the next one is fine. Chrome can then leave the new worker waiting
  // (#598); the app's next start asks it to take over, so load once more.
  let p = page;
  if (busy) {
    for (let i = 0; i < 3; i++) await page.reload({ waitUntil: 'commit' }).catch(() => {});
    await page.reload({ waitUntil: 'commit', timeout: 20000 }).catch(() => {});
  }
  let settled = await settles(p, busy ? 20000 : 15000);
  if (!settled && busy) {
    // #598, measured over ~600 runs of three reloads in a row during the install:
    // about 1 in 30 times Chrome itself holds the swap (the new version waits with
    // nothing left to do, or the page's files hang with nothing open in either
    // worker) until its 5-minute event limit. The app can't end that; a student
    // ends it by closing the app and opening it again, so do that: a fresh page
    // took over every time it was tried. Still failing after that is a real stall.
    const fresh = await page.context().newPage();
    await page.close();
    open.clear();
    fresh.on('request', (r) => open.add(key(r)));
    fresh.on('requestfinished', (r) => open.delete(key(r)));
    fresh.on('requestfailed', (r) => open.delete(key(r)));
    p = fresh;
    // The app's own start can switch versions mid-load and cut this load short.
    await fresh.goto(`${base}/`, { waitUntil: 'commit' }).catch(() => fresh.goto(`${base}/`, { waitUntil: 'commit' }));
    settled = await settles(p, 20000);
  }
  if (!settled) {
    await explainStall(p, open);
    throw new Error('The new version did not take over and load: see "Stall" lines above (#598).');
  }

  // Only list names: caches.open() here would recreate a cache just deleted.
  const keys = () => p.evaluate(() => caches.keys()).catch(() => [] as string[]);
  await expect.poll(keys, { timeout: 5000 }).toEqual([`clarity-desk-v${N + 1}`]);
  // ...and nothing brings the old one back afterwards.
  await p.waitForTimeout(2000);
  expect(await keys()).toEqual([`clarity-desk-v${N + 1}`]);
});

// #598: Chrome can leave a new version waiting after its own skipWaiting(), and a
// plain reload does not wake it. The app asks it again on start and on Switch.
for (const via of ['Switch', 'the More row', 'the next start'] as const) test(`a version left waiting takes over on ${via}`, async ({ page }) => {
  if (via === 'the More row') await page.setViewportSize({ width: 393, height: 852 });
  next = false;
  hold = false;
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
  });
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.evaluate(activated);
  await page.reload({ waitUntil: 'load' });

  next = true;
  hold = true;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => reg!.update()));
  const waiting = () => page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => reg?.waiting?.state ?? null));
  await expect.poll(waiting).toBe('installed');
  await page.waitForTimeout(1000);
  expect(await waiting()).toBe('installed');   // the hold works: nothing else wakes it

  const reloaded = page.waitForEvent('load');
  if (via === 'Switch') {
    const change = page.getByRole('button', { name: 'Switch: New version ready' });
    await expect(change).toBeVisible();
    await page.waitForTimeout(400);   // it ignores a tap that lands as it arrives
    await change.click();
  } else if (via === 'the More row') {
    await page.locator('#bnav-more').click();
    await page.locator('#more-version').click();
  } else {
    await page.reload();
  }
  await reloaded;
  const active = () => page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => [reg?.active?.state, reg?.waiting?.state ?? null]));
  await expect.poll(active, { timeout: 10000 }).toEqual(['activated', null]);
  await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 5000 }).toEqual([`clarity-desk-v${N + 1}`]);
});

if (process.env.CD_COMPAT_PROBE === '1') compatTests(() => base, enabled => {
  next = enabled;
  hold = false;
  return `clarity-desk-v${N + 1}`;
});
