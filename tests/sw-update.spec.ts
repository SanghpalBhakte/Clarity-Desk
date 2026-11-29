import { test, expect } from '@playwright/test';
import http from 'http';
import type { AddressInfo } from 'net';

// #496: after an update from version N to N+1, only the N+1 cache is left.
// Browsers fetch a worker's script outside Playwright's routing, so a small
// proxy in front of the test server hands out the next version's sw.js.
let server: http.Server;
let base = '';
let next = false;
let N = 0;

test.beforeAll(async ({ baseURL }) => {
  const sw = await (await fetch(`${baseURL}/sw.js`)).text();
  N = Number(sw.match(/clarity-desk-v(\d+)/)![1]);
  server = http.createServer(async (req, res) => {
    const up = await fetch(`${baseURL}${req.url}`);
    let body: Buffer | string = Buffer.from(await up.arrayBuffer());
    if (req.url!.split('?')[0] === '/sw.js' && next) body = sw.replace(`clarity-desk-v${N}`, `clarity-desk-v${N + 1}`);
    res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') || '', 'Cache-Control': 'no-store' });
    res.end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => { server?.close(); });

const activated = () => navigator.serviceWorker.getRegistration().then(async (reg) => {
  const w = reg!.installing || reg!.waiting || reg!.active!;
  if (w.state !== 'activated') await new Promise((r) => w.addEventListener('statechange', () => w.state === 'activated' && r(0)));
});

for (const busy of [false, true]) test(`an update leaves only the new version's cache${busy ? ' (page reloading meanwhile)' : ''}`, async ({ page }) => {
  next = false;
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.evaluate(activated);
  await page.reload({ waitUntil: 'load' });
  expect(await page.evaluate(() => caches.keys())).toEqual([`clarity-desk-v${N}`]);

  next = true;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((reg) => { void reg!.update(); }));
  // The old worker is still answering the page's requests while the new one
  // installs: its late saves must not bring the old cache back.
  if (busy) for (let i = 0; i < 3; i++) await page.reload({ waitUntil: 'commit' });
  await page.waitForLoadState('load');
  await page.evaluate(activated);

  // Only list names: caches.open() here would recreate a cache just deleted.
  const keys = () => page.evaluate(() => caches.keys()).catch(() => [] as string[]);
  await expect.poll(keys, { timeout: 5000 }).toEqual([`clarity-desk-v${N + 1}`]);
  // ...and nothing brings the old one back afterwards.
  await page.waitForTimeout(2000);
  expect(await keys()).toEqual([`clarity-desk-v${N + 1}`]);
});
