import { test, expect, type Page } from '@playwright/test';
import http from 'http';
import type { AddressInfo } from 'net';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// The saved app with the network really gone, in both engines: Chrome (test:pwa-smoke) and
// Safari's (test:iphone). In WebKit, Playwright's page.route does not see requests that pass
// through the service worker, so this server itself goes away instead. Nothing here opens
// feedback or a photo scan: with the service worker on, those requests could not be faked.
test.use({ serviceWorkers: 'allow' });

let server: http.Server;
let base = '';
let N = 0;
let next = false;                               // hand out version N+1's sw.js, left waiting (#598)
let network: 'on' | 'gone' | 'stalled' = 'on';

test.beforeAll(async ({ baseURL }) => {
  const sw = await (await fetch(`${baseURL}/sw.js`)).text();
  N = Number(sw.match(/clarity-desk-v(\d+)/)![1]);
  server = http.createServer(async (req, res) => {
    if (network === 'gone') { req.socket.destroy(); return; }
    if (network === 'stalled') return;          // never answers
    const up = await fetch(`${baseURL}${req.url}`);
    let body: Buffer | string = Buffer.from(await up.arrayBuffer());
    if (req.url!.split('?')[0] === '/sw.js' && next) body = sw.replace(`clarity-desk-v${N}`, `clarity-desk-v${N + 1}`).replace('\n  self.skipWaiting();\n', '\n');
    res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') || '', 'Cache-Control': 'no-store' });
    res.end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => { server?.closeAllConnections(); server?.close(); });

// tab-answer.js is the last file the app asks for as it starts. (The cd-app-ready mark cannot be
// read here: a fixed clock replaces `performance` too.)
const started = (page: Page) => page.waitForFunction(() => !!(window as any).tabAnswer, null, { timeout: 20_000 });

// One online visit, then a second one that the saved copy is in charge of.
async function visited(page: Page) {
  next = false;
  network = 'on';
  await page.clock.setFixedTime(new Date(MESSY_AT));
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto(`${base}/`);
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 20_000 }).toBe('activated');
  await page.reload();
  await started(page);
}

async function reopen(page: Page) {
  await page.reload({ waitUntil: 'commit' });
  await started(page);
}

test('with no network the app opens, a class can be marked, and the mark is there next time', async ({ page }) => {
  const errors: string[] = [];
  await visited(page);
  page.on('pageerror', (e) => errors.push(e.message));
  network = 'gone';
  await reopen(page);

  await page.evaluate(() => (window as any).navigate('timetable'));
  const present = page.locator('#page-timetable button[aria-label$=" as attended"][aria-pressed="false"]').first();
  const label = (await present.getAttribute('aria-label', { timeout: 10_000 }))!;
  await present.click();
  const marked = page.locator(`#page-timetable button[aria-label="${label}"]`).first();
  await expect(marked).toHaveAttribute('aria-pressed', 'true');

  await reopen(page);
  await page.evaluate(() => (window as any).navigate('timetable'));
  await expect(marked).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(500);   // the update check has had its answer
  expect(errors, errors.join(' | ')).toEqual([]);
});

test('on a stalled network the app opens from the saved copy', async ({ page }) => {
  await visited(page);
  network = 'stalled';
  const from = Date.now();
  await reopen(page);
  expect(Date.now() - from, 'about 3 s after it is opened').toBeLessThan(8000);
});

test('Switch brings the new version, and it opens with no network straight after', async ({ page }) => {
  await visited(page);
  next = true;
  await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => { void r!.update(); }));
  const change = page.getByRole('button', { name: 'Switch: New version ready' });
  await expect(page.locator('.cd-say')).toHaveAttribute('data-t', 'New version');
  // The clock stands still here: move it to Switch, then past the moment it ignores a stray tap.
  await page.clock.setFixedTime(new Date(new Date(MESSY_AT).getTime() + 5000));
  await expect(change).toBeVisible();
  await page.clock.setFixedTime(new Date(new Date(MESSY_AT).getTime() + 6000));
  const reloaded = page.waitForEvent('load');   // the app reloads itself once the new version is in charge
  await change.click();
  await reloaded;
  await expect.poll(() => page.evaluate(() => caches.keys()).catch(() => []), { timeout: 10_000 }).toEqual([`clarity-desk-v${N + 1}`]);
  await started(page);
  network = 'gone';
  await reopen(page);
  expect(await page.evaluate(() => caches.keys())).toEqual([`clarity-desk-v${N + 1}`]);
});
