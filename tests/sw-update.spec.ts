import { test, expect, type Page, type Request } from '@playwright/test';
import http from 'http';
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
  console.error('Stall: page requests not finished:', JSON.stringify([...open]));
  console.error('Stall: page readyState:', await page.evaluate(() => document.readyState).catch(first));
  console.error('Stall: registration:', JSON.stringify(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => ({
    installing: r?.installing?.state, waiting: r?.waiting?.state, active: r?.active?.state, controlled: !!navigator.serviceWorker.controller,
  }))).catch(first)));
  for (const w of page.context().serviceWorkers()) {
    console.error('Stall: worker:', JSON.stringify(await w.evaluate(() => ({
      state: (self as any).serviceWorker?.state, cache: (globalThis as any).eval('CACHE_NAME'),
      unsettled: (self as any).__unsettled?.(), notes: (self as any).__notes, aliveMs: Math.round(performance.now()),
    })).catch(first)));
  }
}

const activated = () => navigator.serviceWorker.getRegistration().then(async (reg) => {
  const w = reg!.installing || reg!.waiting || reg!.active!;
  if (w.state !== 'activated') await new Promise((r) => w.addEventListener('statechange', () => w.state === 'activated' && r(0)));
});

for (const busy of [false, true]) test(`an update leaves only the new version's cache${busy ? ' (page reloading meanwhile)' : ''}`, async ({ page }) => {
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
  if (busy) {
    for (let i = 0; i < 3; i++) await page.reload({ waitUntil: 'commit' }).catch(() => {});
    if (!(await page.reload({ waitUntil: 'load', timeout: 20000 }).then(() => true, () => false))) {
      await explainStall(page, open);
      throw new Error('The page never finished loading after the reloads: see "Stall" lines above (#598).');
    }
  }
  await page.waitForLoadState('load');
  const tookOver = await Promise.race([page.evaluate(activated).then(() => true), new Promise<false>((r) => setTimeout(() => r(false), 15000))]);
  if (!tookOver) {
    await explainStall(page, open);
    throw new Error('The new version did not take over within 15 s: see "Stall" lines above (#598).');
  }

  // Only list names: caches.open() here would recreate a cache just deleted.
  const keys = () => page.evaluate(() => caches.keys()).catch(() => [] as string[]);
  await expect.poll(keys, { timeout: 5000 }).toEqual([`clarity-desk-v${N + 1}`]);
  // ...and nothing brings the old one back afterwards.
  await page.waitForTimeout(2000);
  expect(await keys()).toEqual([`clarity-desk-v${N + 1}`]);
});

// #598: Chrome can leave a new version waiting after its own skipWaiting(), and a
// plain reload does not wake it. The app asks it again on start and on Refresh.
for (const via of ['the Refresh button', 'the next start'] as const) test(`a version left waiting takes over on ${via}`, async ({ page }) => {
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
  if (via === 'the Refresh button') {
    const banner = page.locator('#update-available-banner');
    await expect(banner).toBeVisible();
    await banner.getByRole('button', { name: 'Refresh' }).click();
  } else {
    await page.reload();
  }
  await reloaded;
  const active = () => page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => [reg?.active?.state, reg?.waiting?.state ?? null]));
  await expect.poll(active, { timeout: 10000 }).toEqual(['activated', null]);
  await expect.poll(() => page.evaluate(() => caches.keys()), { timeout: 5000 }).toEqual([`clarity-desk-v${N + 1}`]);
});
