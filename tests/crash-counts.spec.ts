import { test, expect, Page } from '@playwright/test';

// Crash counts in a real browser, on the live address with every outside service blocked: the page
// comes from the test server, and the count is caught here, so nothing real is counted.
const LIVE = 'https://claritydesk.web.app';

async function openLive(page: Page, baseURL: string, breakApp: (js: string) => string, usage?: object) {
  const counts: string[] = [];
  await page.addInitScript((u) => {
    Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    if (u) localStorage.setItem('cos_usage', JSON.stringify(u));
  }, usage);
  await page.context().route('**/*', async (r) => {
    const url = new URL(r.request().url());
    if (url.hostname.endsWith('goatcounter.com')) { counts.push(url.searchParams.get('p')!); return r.fulfill({ status: 200, body: '' }); }
    if (url.origin !== LIVE) return r.abort();
    const res = await r.fetch({ url: baseURL + url.pathname + url.search });
    if (url.pathname === '/app.js') return r.fulfill({ response: res, body: breakApp(await res.text()) });
    return r.fulfill({ response: res });
  });
  await page.goto(`${LIVE}/`, { waitUntil: 'load' });
  return () => counts.filter((c) => c.startsWith('app_crash/'));
}
test.use({ serviceWorkers: 'block' });

test('a crash in the open app is counted by place, once', async ({ page, baseURL }) => {
  const crashes = await openLive(page, baseURL!, (js) => `${js}\nwindow.breakIt = () => { const student = null; student.name; };\n`);
  await page.waitForFunction(() => performance.getEntriesByName('cd-app-ready').length > 0);
  expect(crashes(), 'an ordinary start counts no crash').toEqual([]);
  await page.evaluate(() => { (window as any).navigate('timetable'); for (let i = 0; i < 3; i++) setTimeout((window as any).breakIt); });
  await expect.poll(crashes).toHaveLength(1);
  expect(crashes()[0]).toMatch(/^app_crash\/v\d+\/timetable\/app\/\d+-\d+$/);
});

test('an app file the phone cannot read is counted, though the app never starts', async ({ page, baseURL }) => {
  const crashes = await openLive(page, baseURL!, (js) => `${js}\nconst = broken;\n`);
  await expect.poll(crashes).toHaveLength(1);
  expect(crashes()[0]).toMatch(/^app_crash\/v\d+\/start\/app\/\d+-\d+$/);
});

test('switched off in Settings, a crash is not counted', async ({ page, baseURL }) => {
  const crashes = await openLive(page, baseURL!, (js) => `${js}\nsetTimeout(() => { null.x; }, 200);\n`, { optOut: true });
  await page.waitForFunction(() => performance.getEntriesByName('cd-app-ready').length > 0);
  await page.waitForTimeout(800);
  expect(crashes()).toEqual([]);
});
