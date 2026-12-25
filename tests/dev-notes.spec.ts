import { test, expect, Browser, Page } from '@playwright/test';
// @ts-ignore -- plain .mjs fixture shared with node tests
import { MESSY_DESK, MESSY_FLAGS } from './messy-desk.mjs';

// Dev Notes (dev-notes.js): the notes and their window load when opened, not with the app.
// They are saved in advance, so they open offline too.

async function open(browser: Browser, o: { sw?: boolean } = {}, phone = false): Promise<Page & { errs: string[]; asked: string[] }> {
  const c = await browser.newContext({ viewport: phone ? { width: 393, height: 852 } : { width: 1280, height: 800 }, hasTouch: phone, isMobile: phone, timezoneId: 'Asia/Kolkata', serviceWorkers: o.sw ? 'allow' : 'block' });
  const p = await c.newPage() as Page & { errs: string[]; asked: string[] };
  p.errs = []; p.asked = [];
  p.on('pageerror', (e) => p.errs.push(e.message));
  p.on('request', (r) => { if (/\/dev-notes\.js/.test(r.url())) p.asked.push(r.url()); });
  await p.addInitScript((d) => { for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string); }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await p.goto('/', { waitUntil: 'load' });
  await p.waitForFunction(() => typeof (window as any).navigate === 'function');
  return p;
}
const sheet = (p: Page) => p.locator('#dev-notes-modal-backdrop');
const card = (p: Page) => sheet(p).locator('.dev-update-card');

test('Dev Notes load when opened from Settings, and the time buttons work', async ({ browser }, info) => {
  const p = await open(browser, {}, info.project.name === 'chromium-mobile');
  await p.waitForTimeout(1500);
  expect(p.asked, 'the app starts without them').toEqual([]);
  await p.evaluate(() => (window as any).navigate('settings'));
  const button = p.getByRole('button', { name: "See what's new" });
  if (!(await button.isVisible())) await p.evaluate(() => document.querySelectorAll('#page-settings details').forEach((d) => { (d as HTMLDetailsElement).open = true; }));
  await button.dblclick();                                    // a hurried double tap still opens one window
  await expect(sheet(p)).toHaveCount(1);
  await sheet(p).getByRole('tab', { name: 'Recent' }).click();
  await expect(sheet(p).getByRole('tab', { name: 'Recent' })).toHaveAttribute('aria-selected', 'true');
  await expect.poll(() => card(p).count()).toBeGreaterThanOrEqual(20);
  await expect(card(p).first().locator('.dev-update-title')).not.toBeEmpty();
  await sheet(p).getByRole('button', { name: 'Done' }).click();
  await expect(sheet(p)).toHaveCount(0);
  expect(p.errs).toEqual([]);
  await p.context().close();
});

test('Dev Notes open offline from the saved copy', async ({ browser }) => {
  const p = await open(browser, { sw: true });
  await p.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  await expect.poll(() => p.evaluate(async () => !!navigator.serviceWorker.controller && !!(await caches.match(new URL('dev-notes.js', location.href).href)))).toBe(true);
  await p.context().setOffline(true);
  await p.reload({ waitUntil: 'load' });
  await p.waitForFunction(() => typeof (window as any).showDevNotesModal === 'function');
  await p.evaluate(() => { void (window as any).showDevNotesModal('all'); });
  await expect.poll(() => card(p).count()).toBeGreaterThanOrEqual(20);
  await p.context().close();
});

test('if they cannot load, a message says so and the next try works', async ({ browser }) => {
  const p = await open(browser);
  await p.route('**/dev-notes.js*', (r) => r.abort());
  await p.evaluate(() => { void (window as any).showDevNotesModal('all'); });
  await expect(p.locator('#toast-container .toast')).toContainText('Couldn’t open Dev Notes');
  await expect(sheet(p)).toHaveCount(0);
  await p.unroute('**/dev-notes.js*');
  await p.evaluate(() => { void (window as any).showDevNotesModal('all'); });
  await expect.poll(() => card(p).count()).toBeGreaterThanOrEqual(20);
  expect(p.errs).toEqual([]);
  await p.context().close();
});
