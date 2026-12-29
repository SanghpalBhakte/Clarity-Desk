import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// The phone's Back: one press closes one open thing; between pages it goes to Today, then leaves the app.
// A computer has no Android Back, so press() asks the browser's own CloseWatcher, as Android does, and
// goes back a page only when nothing is open.
test.use({
  viewport: { width: 393, height: 852 }, hasTouch: true, timezoneId: 'Asia/Kolkata',
  userAgent: 'Mozilla/5.0 (Linux; Android 15; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36',
});

async function open(page: Page, { address = '/', watcher = true, before = '' } = {}) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript(({ desk, watcher }) => {
    const w = window as any, Real = w.CloseWatcher;
    w.live = [];
    w.CloseWatcher = watcher && Real ? class extends Real {
      constructor() { super(); w.live.push(this); this.addEventListener('close', () => { w.live = w.live.filter((x: unknown) => x !== this); }); }
      destroy() { super.destroy(); w.live = w.live.filter((x: unknown) => x !== this); }
    } : undefined;
    if (!location.protocol.startsWith('http') || sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(desk)) localStorage.setItem(k, v as string);
  }, { desk: { ...MESSY_DESK, ...MESSY_FLAGS }, watcher });
  await page.goto('about:blank');
  if (before) { await page.goto('/404.html'); await page.evaluate(before); }
  await page.goto(address);
  await page.waitForFunction(() => !!(window as any).appBack);
}
const run = (page: Page, js: string) => page.evaluate(js);
const press = async (page: Page) => {
  const asked = await page.evaluate(() => { const w = (window as any).live.at(-1); w?.requestClose(); return !!w; });
  if (!asked) await page.goBack();
};
const on = (page: Page, name: string) => expect(page.locator('.section-page.active')).toHaveAttribute('data-page', name);
const tab = (page: Page, name: string) => page.locator(`.bottom-nav-item[data-nav="${name}"]`).click();
const leaves = async (page: Page) => { await press(page); await expect.poll(() => page.url()).toBe('about:blank'); };
const androidOnly = () => test.skip(test.info().project.name.startsWith('webkit'), 'Safari has no CloseWatcher; the iPhone test below covers it');
const taskSheet = (page: Page) => page.locator('#add-task-backdrop');

test('an open sheet closes and the page stays; typed text is asked about and kept', async ({ page }) => {
  androidOnly();
  await open(page);
  await tab(page, 'assignments');
  await run(page, 'showAddTaskModal()');
  await press(page);
  await expect(taskSheet(page)).toHaveCount(0);
  await on(page, 'assignments');

  await run(page, 'showAddTaskModal()');
  await page.locator('#task-title').fill('Record file');
  await press(page);
  await expect(page.getByRole('button', { name: 'Keep writing' })).toBeVisible();
  await press(page);   // Back on the question keeps the text
  await expect(page.locator('#app-confirm-backdrop')).toHaveCount(0);
  await expect(page.locator('#task-title')).toHaveValue('Record file');
  await press(page);
  await page.locator('#app-confirm-backdrop').getByRole('button', { name: 'Close', exact: true }).click();
  await expect(taskSheet(page)).toHaveCount(0);
  await press(page);
  await on(page, 'dashboard');
  await leaves(page);
});

test('More, a class, Ask Desk and a Settings section each close first', async ({ page }) => {
  androidOnly();
  await open(page);
  await page.locator('#bnav-more').click();
  await press(page);
  await expect(page.locator('#more-sheet')).toHaveAttribute('aria-hidden', 'true');
  await on(page, 'dashboard');

  await tab(page, 'timetable');
  await page.locator('#page-timetable .tt-face').first().click();
  await expect(page.locator('body')).toHaveClass(/c2-sheeted/);
  await press(page);
  await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
  await on(page, 'timetable');

  await run(page, 'toggleAssistant()');
  await press(page);
  await expect(page.locator('#cd-assistant-panel')).toHaveAttribute('aria-hidden', 'true');
  await on(page, 'timetable');

  await page.locator('#bnav-more').click();
  await page.locator('#more-sheet [data-nav="settings"]').click();
  await run(page, `openSettingsSection('look')`);
  await press(page);
  await expect(page.locator('body')).not.toHaveClass(/st-open/);
  await on(page, 'settings');
  await press(page);
  await on(page, 'dashboard');
  await leaves(page);
});

test('after many tabs, Back is Today and then out; quick taps do not confuse it', async ({ page }) => {
  await open(page);
  for (const name of ['timetable', 'subjects', 'assignments', 'timetable', 'assignments']) await tab(page, name);
  await press(page);
  await on(page, 'dashboard');
  await tab(page, 'subjects');
  await run(page, `for (const t of ['dashboard', 'assignments', 'dashboard', 'timetable']) document.querySelector('.bottom-nav-item[data-nav="' + t + '"]').click()`);
  await on(page, 'timetable');
  await expect.poll(() => page.evaluate(() => [location.hash, history.state.back].join())).toBe('#timetable,1');
  await press(page);
  await on(page, 'dashboard');
  await leaves(page);
});

test('a subject goes back to where it was opened, by the phone and by the arrow', async ({ page }) => {
  await open(page);
  const name = await page.evaluate(() => Object.values((window as any).state.timetable || {}).flat().map((c: any) => c.subject).find(Boolean) || 'Data Structures');
  const hub = page.locator('#page-subjects .hub-back');
  for (const from of ['subjects', 'timetable']) {
    for (const back of [press, (p: Page) => run(p, 'navigateBack()')]) {
      await tab(page, from);
      await run(page, `openSubjectHub(${JSON.stringify(name)})`);
      await expect(hub).toBeVisible();
      await back(page);
      await expect(hub).toBeHidden();
      await on(page, from);
    }
  }
  await press(page);
  await on(page, 'dashboard');
  await leaves(page);
});

test('reloaded on a subject: it stays open, and Back still goes to the list, then Today', async ({ page }) => {
  await open(page);
  const name = await page.evaluate(() => Object.values((window as any).state.timetable || {}).flat().map((c: any) => c.subject).find(Boolean) || 'Data Structures');
  const hub = page.locator('#page-subjects .hub-back');
  await tab(page, 'subjects');
  await run(page, `openSubjectHub(${JSON.stringify(name)})`);
  await expect(hub).toBeVisible();
  await page.reload();
  await expect(hub).toBeVisible();
  await press(page);
  await expect(hub).toBeHidden();
  await on(page, 'subjects');
  await press(page);
  await on(page, 'dashboard');
});

test('opened from a reminder: Today, then out', async ({ page }) => {
  await open(page, { address: '/#assignments' });
  await on(page, 'assignments');
  await press(page);
  await on(page, 'dashboard');
  await leaves(page);
});

test('a question with no harmless answer stays open', async ({ page }) => {
  androidOnly();
  await open(page);
  await run(page, `document.body.insertAdjacentHTML('beforeend', '<div class="modal-backdrop" id="must-pick"><div class="modal"><button>Keep both</button></div></div>')`);
  await press(page);
  await press(page);
  await expect(page.locator('#must-pick')).toBeVisible();
  await on(page, 'dashboard');
});

test('iPhone and older browsers: going back a page closes the sheet and keeps the page', async ({ page }) => {
  await open(page, { watcher: false });
  await tab(page, 'assignments');
  await run(page, 'showAddTaskModal()');
  await page.goBack();
  await expect(taskSheet(page)).toHaveCount(0);
  await on(page, 'assignments');
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#assignments');
  await page.goBack();
  await on(page, 'dashboard');
});

test('steps left by the version before this one never trap or throw the student out', async ({ page }) => {
  await open(page, { before: `history.pushState(null, '', '/#dashboard'); history.pushState({ ttDay: 2 }, '', '/#timetable'); history.pushState(null, '', '/#assignments')`, address: '/#calendar' });
  await on(page, 'calendar');
  await tab(page, 'dashboard');
  await expect.poll(() => page.evaluate(() => [location.hash, history.state.back].join())).toBe('#dashboard,0');
  await tab(page, 'subjects');
  await press(page);
  await on(page, 'dashboard');
});
