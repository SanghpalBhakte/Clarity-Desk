import { test, expect, type Page } from '@playwright/test';
import http from 'http';
import type { AddressInfo } from 'net';
import { MESSY_DESK, MESSY_FLAGS } from './messy-desk.mjs';

// "New version / Switch": one tap always works, and an old page always hears about a new version.
// A small server stands in front of the test server and "ships" version N+1: the page's own number
// (index.html) and the worker (sw.js) change together, as in a real ship. The clock is real here:
// the tap guard reads performance.now(), which page.clock.setFixedTime() does not stop.
test.use({ serviceWorkers: 'allow' });

let server: http.Server;
let base = '';
let N = 0;
let shipped = false;                 // hand out version N+1
let hold = false;                    // ...and leave its worker waiting, as Chrome sometimes does (#598)
let stalled = new Set<string>();     // addresses that get no answer until release()
let parked: (() => void)[] = [];
let asked: string[] = [];
const release = () => { stalled = new Set(); parked.splice(0).forEach((go) => go()); };

test.beforeAll(async ({ baseURL }) => {
  N = Number((await (await fetch(`${baseURL}/sw.js`)).text()).match(/clarity-desk-v(\d+)/)![1]);
  server = http.createServer(async (req, res) => {
    const path = req.url!.split('?')[0];
    asked.push(path);
    if (stalled.has(path)) await new Promise<void>((go) => parked.push(go));
    const up = await fetch(`${baseURL}${req.url}`);
    let body: Buffer | string = Buffer.from(await up.arrayBuffer());
    if (shipped && ['/', '/index.html', '/sw.js'].includes(path)) {
      body = body.toString().replaceAll(`?v=${N}`, `?v=${N + 1}`).replace(`clarity-desk-v${N}`, `clarity-desk-v${N + 1}`);
      if (hold) body = body.replace('\n  self.skipWaiting();\n', '\n');
    }
    res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') || '', 'Cache-Control': 'no-store' });
    res.end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterEach(() => release());
test.afterAll(() => { server?.closeAllConnections(); server?.close(); });

const started = (page: Page) => page.waitForFunction(() => !!(window as any).tabAnswer, null, { timeout: 20_000 });
const pageVersion = (page: Page) => page.evaluate(() => Number(document.querySelector('script[src^="firebase-config.js?v="]')!.getAttribute('src')!.split('v=')[1]));
const message = (page: Page) => page.locator('.cd-say[data-t="New version"], .cd-say[data-t="Switch"], .toast[data-key="note:version"]');
// Ends when the browser has nothing newer left to install or wake.
const workerIs = (page: Page, version: number) => expect.poll(() => page.evaluate(() => caches.keys()).catch(() => []), { timeout: 20_000 }).toEqual([`clarity-desk-v${version}`]);

// The app, open on version N with its own worker in charge.
async function onOldVersion(page: Page, size = { width: 393, height: 852 }) {
  shipped = hold = false;
  release();
  await page.setViewportSize(size);
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto(`${base}/`);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 20_000 }).toBe('activated');
  await page.reload();
  await started(page);
  expect(await pageVersion(page)).toBe(N);
  await expect.poll(() => asked.includes('/sw.js'), { message: 'it looks for a new version as it starts' }).toBe(true);
}
const lookForUpdate = (page: Page) => page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => { void r!.update(); }));
// Opens the app again on a network too slow for the page itself: the saved, old page shows after 3 s.
async function reopenOnSlowNetwork(page: Page) {
  stalled.add('/');
  await page.reload({ waitUntil: 'commit' });
  await started(page);
  expect(await pageVersion(page), 'the saved page opened').toBe(N);
}

for (const [where, size] of [['phone', { width: 393, height: 852 }], ['laptop', { width: 1280, height: 800 }]] as const) {
  for (const [when, words, wait] of [['as soon as the message is readable', 'New version', 500], ['the moment Switch appears', 'Switch', 0]] as const) {
    test(`${where}: a tap ${when} switches`, async ({ page }) => {
      await onOldVersion(page, size);
      shipped = true;
      await lookForUpdate(page);
      await page.waitForFunction((t) => document.querySelector<HTMLElement>('.cd-say')?.dataset.t === t, words, { polling: 'raf', timeout: 20_000 });
      await page.waitForTimeout(wait);
      const at = (await page.locator('.cd-say').boundingBox())!;
      await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2);
      await expect.poll(() => pageVersion(page).catch(() => 0), { message: 'one tap brings the new version', timeout: 5000 }).toBe(N + 1);
    });
  }
}

// The control: with nothing in the way the tap works, so the tests above fail for their own reason.
test('a tap once Switch has been up for a second switches', async ({ page }) => {
  await onOldVersion(page);
  shipped = true;
  await lookForUpdate(page);
  await expect(page.locator('.cd-say')).toHaveAttribute('data-t', 'Switch', { timeout: 20_000 });
  await page.waitForTimeout(1000);
  await page.locator('.cd-say').click();
  await expect.poll(() => pageVersion(page).catch(() => 0), { timeout: 5000 }).toBe(N + 1);
});

// The new version is fully saved on the phone, but Chrome keeps the old worker in charge while one of
// its requests has no answer. Switch then reloads after 2 s into the old saved page.
test('Switch brings the saved new version while an old request is still unanswered', async ({ page }) => {
  test.setTimeout(100_000);
  await onOldVersion(page);
  await reopenOnSlowNetwork(page);
  stalled.clear();                     // the network is fine again; only that one old request stays unanswered
  shipped = true;
  await lookForUpdate(page);
  await expect(page.locator('.cd-say')).toHaveAttribute('data-t', 'Switch', { timeout: 45_000 });   // the browser holds the download back for about 20 s
  await page.waitForTimeout(1000);
  await page.locator('.cd-say').click();
  await expect.poll(() => pageVersion(page).catch(() => 0), { message: 'the new version opens', timeout: 15_000 }).toBe(N + 1);
});

test('an app left open looks for a new version when it comes back to the front', async ({ page }) => {
  await onOldVersion(page);
  await page.waitForTimeout(3000);   // the start-up check is over
  asked = [];
  shipped = true;
  const hidden = (h: boolean) => page.evaluate((x) => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => x });
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (x ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event(x ? 'blur' : 'focus'));
  }, h);
  await hidden(true);
  await page.waitForTimeout(500);
  await hidden(false);
  await expect.poll(() => asked.filter((p) => p === '/sw.js').length, { message: 'it asked for the newest sw.js', timeout: 8000 }).toBeGreaterThan(0);
});

test('a page that is already the new version is not asked to switch', async ({ page }) => {
  await onOldVersion(page);
  shipped = true;
  await page.reload();
  await started(page);
  expect(await pageVersion(page), 'the network gave the new page').toBe(N + 1);
  let shown = false;
  const until = Date.now() + 8000;
  while (!shown && Date.now() < until) { shown = await message(page).count() > 0; await page.waitForTimeout(100); }
  expect(shown, 'New version offered on the new version').toBe(false);
  await workerIs(page, N + 1);
});

test('an old page says so when the new version was already installing as it opened', async ({ page }) => {
  await onOldVersion(page);
  shipped = true;
  stalled.add('/badge-96.png');      // the install waits for this file
  await lookForUpdate(page);
  await expect.poll(() => asked.includes('/badge-96.png')).toBe(true);
  await reopenOnSlowNetwork(page);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r?.installing?.state))).toBe('installing');
  release();
  await workerIs(page, N + 1);
  await expect(page.locator('#more-version'), 'the row in More').toHaveCount(1, { timeout: 5000 });
});

test('an old page says so when the new version was left waiting before it opened', async ({ page }) => {
  await onOldVersion(page);
  shipped = hold = true;
  await lookForUpdate(page);
  await expect(page.locator('#more-version')).toHaveCount(1, { timeout: 20_000 });
  await reopenOnSlowNetwork(page);
  release();                          // while a page request is unanswered the old worker stays in charge
  await workerIs(page, N + 1);        // the app's start woke it (#598)
  await expect(page.locator('#more-version'), 'the row in More').toHaveCount(1, { timeout: 5000 });
});
