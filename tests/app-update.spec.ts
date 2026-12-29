import { test, expect, type Page } from '@playwright/test';
import http from 'http';
import type { AddressInfo } from 'net';
import { MESSY_DESK, MESSY_FLAGS } from './messy-desk.mjs';

// How one version of the app replaces another (app-update.js, sw.js). A new version waits, and the open
// page keeps every file it needs, until the app updates: by itself when the student comes back after
// five minutes, or on a tap on "Update".
// A small server stands in front of the test server and "ships" version N+1: the page's own number
// (index.html), the worker (sw.js) and the folder the app files come from change together, as in a real ship
// (there the folder is a jsDelivr commit). The clock is real; later() moves the app's idea of now.
test.use({ serviceWorkers: 'allow' });

const APP_FILES = /(["'])((?:app|data|style|desk-assistant|scanners|timetable-ocr|whatsapp-import|syllabus-ui|vault-ui|deadline-import|welcome-tour|start-link|tab-answer|app-update|skip-day|dev-notes)\.(?:js|css))\1(?!:)/g;
const PHONE = { width: 393, height: 852 }, LAPTOP = { width: 1280, height: 800 };
const MIN = 60_000;

let server: http.Server;
let base = '';
let N = 0;
let shipped = false;                 // hand out version N+1
let gone = false;                    // no network at all
let broken = '';                     // this file answers 500
let stalled = new Set<string>();     // addresses that get no answer until release()
let parked: (() => void)[] = [];
let asked: string[] = [];
const release = () => { stalled = new Set(); parked.splice(0).forEach((go) => go()); };

test.beforeAll(async ({ baseURL }) => {
  N = Number((await (await fetch(`${baseURL}/sw.js`)).text()).match(/clarity-desk-v(\d+)/)![1]);
  server = http.createServer(async (req, res) => {
    const path = req.url!.split('?')[0];
    if (gone) { req.socket.destroy(); return; }
    asked.push(path);
    if (stalled.has(path)) await new Promise<void>((go) => parked.push(go));
    if (path === broken) { res.writeHead(500); res.end(); return; }
    const v = shipped ? N + 1 : N;
    const up = await fetch(`${baseURL}${req.url!.replace(/^\/c\d+\//, '/')}`);
    let body: Buffer | string = Buffer.from(await up.arrayBuffer());
    if (['/', '/index.html', '/sw.js'].includes(path)) {
      body = body.toString().replaceAll(`?v=${N}`, `?v=${v}`).replace(`clarity-desk-v${N}`, `clarity-desk-v${v}`).replace(APP_FILES, `$1./c${v}/$2$1`);
    }
    res.writeHead(up.status, { 'Content-Type': up.headers.get('content-type') || '', 'Cache-Control': 'no-store' });
    res.end(body);
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterEach(() => { gone = false; broken = ''; release(); });
test.afterAll(() => { server?.closeAllConnections(); server?.close(); });

const w = (page: Page, code: string) => page.evaluate(code);
const started = (page: Page) => page.waitForFunction(() => !!(window as any).tabAnswer && !!(window as any).appUpdate, null, { timeout: 20_000 });
const pageVersion = (page: Page) => page.evaluate(() => Number(document.querySelector('script[src^="firebase-config.js?v="]')!.getAttribute('src')!.split('v=')[1]));
const opensNew = async (page: Page) => { await expect.poll(() => pageVersion(page).catch(() => 0), { message: 'the new version opens', timeout: 15_000 }).toBe(N + 1); await started(page); };
const staysOld = async (page: Page) => { await page.waitForTimeout(2500); expect(await pageVersion(page), 'still the version that was open').toBe(N); };
const workers = (page: Page) => page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => ({ installing: !!r?.installing, waiting: !!r?.waiting }))).catch(() => null);
const saved = (page: Page) => page.evaluate(() => caches.keys()).catch(() => [] as string[]);
const onlyNewSaved = (page: Page) => expect.poll(() => saved(page), { timeout: 20_000 }).toEqual([`clarity-desk-v${N + 1}`]);
const moreRow = (page: Page) => page.locator('#more-version');
const sideRow = (page: Page) => page.locator('#side-version');
const dot = (page: Page) => page.locator('#bnav-more .bnav-dot');
const popUp = (page: Page) => page.locator('.toast[data-key="note:version"], .cd-say[data-t="New version"], .cd-say[data-t="Update"]');
// Right now: toHaveCount(0) would wait for a message to leave and then pass.
const noPopUp = async (page: Page, why = 'no message') => expect(await popUp(page).count(), why).toBe(0);
const line = (page: Page) => page.locator('#st-version');
const lookForUpdate = (page: Page) => page.evaluate(() => { void navigator.serviceWorker.getRegistration().then((r) => r!.update()); });
// Only Date.now() moves: that is all app-update.js reads.
const later = (page: Page, ms: number) => page.evaluate((ms) => { const was = Date.now.bind(Date); Date.now = () => was() + ms; }, ms);
const show = (page: Page, on: boolean) => page.evaluate((on) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => !on });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (on ? 'visible' : 'hidden') });
  document.dispatchEvent(new Event('visibilitychange'));
}, on);
// Every word a row showed, kept over the reload.
const listen = (page: Page, id: string) => page.evaluate((id) => {
  const row = document.getElementById(id)!;
  new MutationObserver(() => sessionStorage.setItem('__said', (sessionStorage.getItem('__said') || '') + '|' + row.textContent)).observe(row, { childList: true });
}, id);
const said = (page: Page) => page.evaluate(() => sessionStorage.getItem('__said'));
async function awayFor(page: Page, minutes: number) { await show(page, false); await later(page, minutes * MIN); await show(page, true); }

// The app, open on version N with its own worker in charge.
async function onOldVersion(page: Page, size = PHONE) {
  shipped = gone = false;
  release();
  await page.setViewportSize(size);
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) if (!localStorage.getItem('__desk')) localStorage.setItem(k, v as string);
    localStorage.setItem('__desk', '1');
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto(`${base}/`);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 20_000 }).toBe('activated');
  await page.reload();
  await started(page);
  expect(await pageVersion(page)).toBe(N);
  await expect.poll(() => asked.includes('/sw.js'), { message: 'it looks for a new version as it starts' }).toBe(true);
}
// ...and version N+1 downloaded behind it.
async function newOneReady(page: Page, size = PHONE) {
  await onOldVersion(page, size);
  shipped = true;
  await lookForUpdate(page);
  await expect(moreRow(page)).toContainText('New version', { timeout: 20_000 });
}
// Opens the app again on a network too slow for the page itself: the saved, old page shows after 3 s.
async function reopenOnSlowNetwork(page: Page) {
  stalled.add('/');
  await page.reload({ waitUntil: 'commit' });
  await started(page);
  expect(await pageVersion(page), 'the saved page opened').toBe(N);
}

test.describe('the row', () => {
  test('phone: a dot, a row in More, and no message; Update works at the first tap', async ({ page }) => {
    await newOneReady(page);
    await expect(dot(page)).toBeVisible();
    // Red means late here: a new version is not a problem.
    expect(await page.evaluate(() => { const d = document.querySelector('#bnav-more .bnav-dot')!, t = document.createElement('i'); t.style.background = 'var(--c2-ink)'; d.parentElement!.append(t); const same = getComputedStyle(d).backgroundColor === getComputedStyle(t).backgroundColor; t.remove(); return same; })).toBe(true);
    await expect(page.locator('#bnav-more')).toHaveAccessibleName('More, new version ready');
    await page.waitForTimeout(1500);
    await noPopUp(page);
    await page.locator('#bnav-more').click();
    await expect(moreRow(page)).toHaveText(/New version\s*Update/);
    await listen(page, 'more-version');
    await moreRow(page).click();
    await opensNew(page);
    expect(await said(page)).toBe('|Updating…');
    await expect(page.locator('.cd-say')).toHaveAttribute('data-t', 'Updated');
    await expect(page.locator('.cd-say')).toHaveAttribute('data-t', 'What’s new', { timeout: 5000 });
    await expect(dot(page)).toBeHidden();
    await onlyNewSaved(page);
  });

  test('laptop: a row above Settings answers where it was tapped, then opens what is new', async ({ page }) => {
    await newOneReady(page, LAPTOP);
    await expect(sideRow(page)).toHaveText(/New version\s*Update/);
    const [row, settings] = [await sideRow(page).boundingBox(), await page.locator('#sidebar-settings').boundingBox()];
    expect(row!.y + row!.height).toBeLessThanOrEqual(settings!.y);
    await noPopUp(page);
    await listen(page, 'side-version');
    await sideRow(page).click();
    await opensNew(page);
    expect(await said(page)).toBe('|Updating…');
    await expect(sideRow(page)).toHaveText(/Updated\s*What’s new/);
    await page.waitForTimeout(500);
    expect(await page.locator('.cd-say, .toast').count(), 'no message').toBe(0);
    await sideRow(page).click();
    await expect(page.locator('.modal-backdrop')).toContainText(/new/i);
    await expect(sideRow(page)).toHaveCount(0);
  });

  test('laptop, folded sidebar: an icon with a dot and its name; the keyboard works too', async ({ page }) => {
    await newOneReady(page, LAPTOP);
    await page.evaluate(() => (window as any).toggleSidebar());
    await expect(sideRow(page)).toHaveAccessibleName('New version: Update');
    await expect(sideRow(page).locator('svg')).toBeVisible();
    await expect(sideRow(page).locator('.nav-alert-dot')).toBeVisible();
    await sideRow(page).focus();
    await page.keyboard.press('Enter');
    await opensNew(page);
    await expect(page.locator('.cd-say, .toast')).toHaveCount(1);   // an icon alone can't say it worked
  });

  test('the row and the Settings line fit a 320 px phone with large text', async ({ page }) => {
    await newOneReady(page, { width: 320, height: 640 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '20px'; });
    const fits = (sel: string) => page.evaluate((sel) => { const b = document.querySelector(sel)!, r = b.getBoundingClientRect(); return b.scrollWidth <= b.clientWidth + 1 && r.left >= 0 && r.right <= innerWidth && r.height >= 44; }, sel);
    await page.evaluate(() => (window as any).openMoreSheet());
    await expect(moreRow(page)).toBeVisible();
    expect(await fits('#more-version')).toBe(true);
    await page.evaluate(() => { const w = window as any; w.closeMoreSheet(); w.navigateTo('settings'); w.openSettingsSection('help'); });
    await expect(line(page)).toBeVisible();
    expect(await fits('#st-version')).toBe(true);
  });

  test('a first visit and an up-to-date app show no row', async ({ page }) => {
    await onOldVersion(page);
    await page.waitForTimeout(2000);
    for (const r of [moreRow(page), sideRow(page)]) await expect(r).toHaveCount(0);
    await expect(dot(page)).toBeHidden();
  });

  test('still waiting after a day: one message with its own Update button, away from the tabs', async ({ page }) => {
    await newOneReady(page);
    await awayFor(page, 1);
    await page.waitForTimeout(500);
    await noPopUp(page);
    await page.evaluate(() => (window as any).openAssistant());   // busy, so it can't update by itself
    await awayFor(page, 25 * 60);
    await page.evaluate(() => (window as any).closeAssistant());
    await awayFor(page, 1);
    const box = page.locator('.toast[data-key="note:version"]');
    await expect(box).toContainText('New version ready');
    await page.evaluate(() => (window as any).dismissToast('note:version'));
    await awayFor(page, 1);
    await page.waitForTimeout(500);
    await noPopUp(page, 'only once');
    await staysOld(page);
  });
});

test('the one message starts afresh for the next version', async ({ page }) => {
  await onOldVersion(page);
  // Left by a version that arrived with a plain reload: it waited long, and was told about.
  await page.evaluate((n) => sessionStorage.setItem('cos_update_state', JSON.stringify({ from: n - 1, since: Date.now() - 3 * 86400000, told: false })), N);
  await page.reload();
  await started(page);
  shipped = true;
  await lookForUpdate(page);
  await expect(moreRow(page)).toContainText('New version', { timeout: 20_000 });
  await awayFor(page, 1);
  await page.waitForTimeout(500);
  await noPopUp(page);
});

test.describe('nothing is lost while it waits', () => {
  test('with no network, the open page still opens what it has not used yet', async ({ page }) => {
    await newOneReady(page);
    expect(await workers(page)).toEqual({ installing: false, waiting: true });
    gone = true;
    await page.evaluate(() => { void (window as any).showDevNotesModal(); });
    await expect(page.locator('.modal-backdrop')).toContainText(/new/i, { timeout: 5000 });
  });

  test('Update works with no network, and the app opens again after it', async ({ page }) => {
    await newOneReady(page);
    gone = true;
    await page.locator('#bnav-more').click();
    await moreRow(page).click();
    await opensNew(page);
    await onlyNewSaved(page);
    await page.reload();
    await started(page);
    expect(await pageVersion(page)).toBe(N + 1);
  });

  test('Update works while an old request is still unanswered', async ({ page }) => {
    await newOneReady(page);
    stalled.add('/stuck.js');
    await page.evaluate(() => { void fetch('/stuck.js').catch(() => {}); });
    await expect.poll(() => asked.includes('/stuck.js')).toBe(true);
    stalled.add('/');                       // and the network is too slow for the page
    await page.locator('#bnav-more').click();
    await moreRow(page).click();
    await opensNew(page);
  });

  test('Update that is cut off by another link that never opens can be tapped again', async ({ page }) => {
    await newOneReady(page);
    stalled.add('/stuck.js');
    await page.evaluate(() => { void fetch('/stuck.js').catch(() => {}); });
    await expect.poll(() => asked.includes('/stuck.js')).toBe(true);
    await page.evaluate(() => { (window as any).appUpdate.act(); window.dispatchEvent(new Event('beforeunload')); });
    await expect(moreRow(page)).toHaveText('Updating…');
    await expect(moreRow(page)).toHaveText(/New version\s*Update/, { timeout: 15_000 });
    release();
    await page.evaluate(() => (window as any).appUpdate.act());
    await opensNew(page);
  });

  test('a form opened while a tapped Update is stuck is not wiped', async ({ page }) => {
    await newOneReady(page);
    stalled.add('/stuck.js');
    await page.evaluate(() => { void fetch('/stuck.js').catch(() => {}); });
    await expect.poll(() => asked.includes('/stuck.js')).toBe(true);
    await page.evaluate(() => { const w = window as any; w.appUpdate.act(); w.showAddTaskModal(); });
    await expect(moreRow(page)).toHaveText(/New version\s*Update/, { timeout: 15_000 });
    expect(await pageVersion(page)).toBe(N);
    await expect(page.locator('.modal-backdrop')).toBeVisible();
  });

  test('a second tab on the old version is told, and updates too', async ({ page, context }) => {
    await newOneReady(page, LAPTOP);
    const other = await context.newPage();
    await other.setViewportSize(LAPTOP);
    stalled.add('/');
    await other.goto(`${base}/`, { waitUntil: 'commit' });
    await started(other);
    expect(await pageVersion(other)).toBe(N);
    release();
    await sideRow(page).click();
    await opensNew(page);
    expect(await pageVersion(other), 'the other tab is left alone').toBe(N);
    await expect(sideRow(other)).toContainText('Update');
    await sideRow(other).click();
    await opensNew(other);
  });
});

test.describe('it updates itself', () => {
  test('back after five minutes: the new version, with the same place and typed text, and no message', async ({ page }) => {
    // A short phone: after the day's last class Today is too short to scroll 50px on a tall one.
    await newOneReady(page, { width: PHONE.width, height: 600 });
    const box = page.locator('#quick-add-input:visible');
    await box.fill('DBMS viva on Friday');
    await page.evaluate(() => { (document.activeElement as HTMLElement).blur(); window.scrollTo({ top: 300, behavior: 'instant' }); });
    const y = await page.evaluate(() => scrollY);
    expect(y).toBeGreaterThan(50);
    await awayFor(page, 6);
    await opensNew(page);
    await expect(box).toHaveValue('DBMS viva on Friday');
    await expect.poll(() => page.evaluate(() => Math.round(scrollY))).toBe(Math.round(y));
    await page.waitForTimeout(500);
    expect(await page.locator('.cd-say, .toast').count(), 'no message').toBe(0);
    await expect(dot(page)).toBeHidden();
    await expect(moreRow(page)).toHaveText(/Updated\s*What’s new/);
    expect(await page.evaluate(() => sessionStorage.getItem('cos_update_place')), 'typed text is not kept').toBe(null);
    await onlyNewSaved(page);
  });

  test('back after a minute: nothing happens', async ({ page }) => {
    await newOneReady(page);
    await awayFor(page, 1);
    await staysOld(page);
  });

  test('left open, it looks for a new version when it comes back', async ({ page }) => {
    await onOldVersion(page);
    await page.waitForTimeout(3000);   // the start-up check is over
    asked = [];
    await awayFor(page, 1);
    await page.waitForTimeout(1000);
    expect(asked, 'not on every glance').not.toContain('/sw.js');
    shipped = true;
    await awayFor(page, 6);
    await expect(moreRow(page)).toContainText('New version', { timeout: 20_000 });
    expect(await pageVersion(page)).toBe(N);
  });

  const BUSY: Record<string, [string, string]> = {
    'a form is open': [`showAddTaskModal()`, `document.querySelector('.modal-backdrop').remove()`],
    'More is open': [`openMoreSheet()`, `closeMoreSheet()`],
    'Ask Desk is open': [`openAssistant()`, `closeAssistant()`],
    'an Undo is on screen': [`showToast('Task deleted', 'done', { key: 'x', action: { label: 'Undo', fn: () => {} } })`, `closeToast(toastState.visible, true)`],
    'tasks are being selected': [`navigateTo('assignments'); enterTaskSelect()`, `exitTaskSelect()`],
  };
  for (const [what, [start, end]] of Object.entries(BUSY)) test(`it waits while ${what}`, async ({ page }) => {
    await newOneReady(page);
    await w(page, start);
    await page.waitForTimeout(500);
    await awayFor(page, 6);
    await staysOld(page);
    await w(page, end);
    await page.waitForTimeout(500);
    await awayFor(page, 6);
    await opensNew(page);
  });

  test('it waits while a photo is being read, and while its review is open', async ({ page }) => {
    await newOneReady(page);
    await page.evaluate(() => {
      const w = window as any;
      w.Tesseract = { createWorker: async () => ({ recognize: () => new Promise((go) => { w.__read = () => go({ data: { text: 'Optics QA101 9 2 11 81.82%', words: [] } }); }) }) };
      localStorage.setItem('cos_photo_reading', 'device');
      w.showBaselineModal(null, 'scan');
    });
    await page.setInputFiles('#ab-scan-file-input', { name: 'erp.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
    await page.locator('#scan-photo-anyway-btn').click();
    await page.waitForFunction(() => !!(window as any).__read);
    await awayFor(page, 6);
    await staysOld(page);
    await page.evaluate(() => (window as any).__read());
    await expect(page.locator('#ab-review-modal-backdrop')).toBeVisible();
    await awayFor(page, 6);
    await staysOld(page);
    await expect(page.locator('#ab-review-modal-backdrop')).toBeVisible();
    await page.evaluate(() => document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove()));
    await awayFor(page, 6);
    await opensNew(page);
  });

  test('a half-filled field it could not put back keeps the page', async ({ page }) => {
    await newOneReady(page);
    await page.evaluate(() => { const f = document.createElement('input'); f.type = 'number'; f.className = 'x-field'; document.querySelector('.section-page.active')!.append(f); f.value = '42'; });
    await awayFor(page, 6);
    await staysOld(page);
    await expect(page.locator('.x-field')).toHaveValue('42');
  });

  test('an unanswered request: the page stays, and the row still updates it', async ({ page }) => {
    await newOneReady(page);
    stalled.add('/stuck.js');
    await page.evaluate(() => { void fetch('/stuck.js').catch(() => {}); });
    await expect.poll(() => asked.includes('/stuck.js')).toBe(true);
    await awayFor(page, 6);
    await page.waitForTimeout(6000);
    expect(await pageVersion(page)).toBe(N);
    await expect(moreRow(page)).toContainText('Update');
    release();
    await page.waitForTimeout(3000);
    expect(await pageVersion(page), 'it never reloads later, on its own').toBe(N);
    await awayFor(page, 6);
    await opensNew(page);
  });

  test('a reminder tapped as it comes back still opens its task', async ({ page }) => {
    await newOneReady(page);
    const id = await page.evaluate(() => (window as any).state.customTasks[0].id);
    await show(page, false);
    await later(page, 6 * MIN);
    await page.evaluate((id) => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
      document.dispatchEvent(new Event('visibilitychange'));
      setTimeout(() => { location.href = `./?task=${id}#assignments`; }, 30);
    }, id);
    await page.waitForURL(/#assignments/);
    await started(page);
    await expect(page.locator('.modal-backdrop')).toBeVisible({ timeout: 10_000 });
    expect(await page.evaluate(() => location.hash)).toBe('#assignments');
  });
});

test.describe('it opens where you were', () => {
  const text = (page: Page, sel: string) => page.locator(sel).first().innerText().then((t) => t.replace(/\s+/g, ' '));
  test('the Timetable day', async ({ page }) => {
    await newOneReady(page);
    await w(page, `navigateTo('timetable')`);
    await page.evaluate(() => (window as any).setTTDay((new Date().getDay() % 5) + 1));
    await page.waitForTimeout(500);
    const was = await page.evaluate(() => (window as any).state.ttDay);
    expect(was).not.toBe(new Date().getDay());
    await awayFor(page, 6);
    await opensNew(page);
    await expect.poll(() => page.evaluate(() => [(window as any).state.currentPage, (window as any).state.ttDay])).toEqual(['timetable', was]);
  });

  test('the Subject page', async ({ page }) => {
    await newOneReady(page);
    const name = await page.evaluate(() => { const n = (window as any).state.customTasks.find((t: any) => t.subject)?.subject; (window as any).openSubjectHub(n); return n; });
    await page.waitForTimeout(500);
    const was = (await text(page, '#page-subjects')).slice(0, 60);
    await awayFor(page, 6);
    await opensNew(page);
    await expect.poll(() => page.evaluate(() => (window as any).state.activeSubject)).toBe(name);
    await expect.poll(async () => (await text(page, '#page-subjects')).slice(0, 60)).toBe(was);
  });

  test('the Tasks filters', async ({ page }) => {
    await newOneReady(page);
    await w(page, `filterAndNavigateToAssignments('overdue')`);
    await awayFor(page, 6);
    await opensNew(page);
    await expect.poll(() => page.evaluate(() => (window as any).state.assignFilter)).toBe('overdue');
  });

  test('the Calendar month', async ({ page }) => {
    await newOneReady(page);
    await w(page, `navigateTo('calendar'); state.calMonth = '2027-03'; state.calSelected = '2027-03-01'; renderPage('calendar')`).catch(() => {});
    await awayFor(page, 6);
    await opensNew(page);
    await expect.poll(() => page.evaluate(() => (window as any).state.calMonth)).toBe('2027-03');
  });

  test('the open part of Settings', async ({ page }) => {
    await newOneReady(page);
    await w(page, `navigateTo('settings'); openSettingsSection('help')`);
    await awayFor(page, 6);
    await opensNew(page);
    await expect(page.locator('#st-help')).toHaveClass(/is-open/);
  });

  test('the Ask Desk chat', async ({ page }) => {
    await newOneReady(page);
    await w(page, `sendAssistantMessage("What's on tomorrow?")`);
    await expect(page.locator('#cd-chat-thread .cd-msg-bot .cd-bubble')).toHaveCount(1);
    await w(page, `closeAssistant()`);
    await awayFor(page, 6);
    await opensNew(page);
    await w(page, `openAssistant()`);
    await expect(page.locator('#cd-chat-thread .cd-msg-user')).toHaveText("What's on tomorrow?");
    await expect(page.locator('#cd-chat-thread .cd-msg-bot .cd-bubble')).toHaveCount(1);
  });

  test('text typed on other pages, and a half-typed question', async ({ page }) => {
    await newOneReady(page);
    await page.locator('#quick-add-input:visible').fill('Physics lab record Monday');
    await w(page, `openAssistant()`);
    await page.locator('#cd-input').fill('when is my next');
    await w(page, `closeAssistant(); navigateTo('assignments')`);
    await page.locator('.tk-add textarea:visible').fill('Maths tutorial 4');
    await w(page, `navigateTo('timetable')`);
    await page.waitForTimeout(500);
    await awayFor(page, 6);
    await opensNew(page);
    await expect.poll(() => page.evaluate(() => (window as any).state.currentPage)).toBe('timetable');
    await expect(page.locator('#cd-input')).toHaveValue('when is my next');
    await w(page, `navigateTo('assignments')`);
    await expect(page.locator('.tk-add textarea:visible')).toHaveValue('Maths tutorial 4');
    await w(page, `navigateTo('dashboard')`);
    await expect(page.locator('#quick-add-input:visible')).toHaveValue('Physics lab record Monday');
  });

  test('a task being typed on Tasks when Update is tapped', async ({ page }) => {
    await newOneReady(page);
    await w(page, `navigateTo('assignments')`);
    await page.locator('.tk-add textarea:visible').fill('Compiler design viva');
    await page.evaluate(() => (window as any).appUpdate.act());
    await opensNew(page);
    await expect(page.locator('.tk-add textarea:visible')).toHaveValue('Compiler design viva');
  });

  test('a Vault search, with its results', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('cos_custom_links', JSON.stringify([{ subject: 'Maths', code: 'MA', color: '#394B63', resources: [{ label: 'Unit 1 notes', url: 'https://example.com/u1' }] }])));
    await newOneReady(page);
    await w(page, `navigateTo('links')`);
    await page.locator('#vault-search').fill('zzqq');
    await expect(page.locator('#vault-grid')).toContainText('Nothing matches');
    await awayFor(page, 6);
    await opensNew(page);
    await expect(page.locator('#vault-search')).toHaveValue('zzqq');
    await expect(page.locator('#vault-grid')).toContainText('Nothing matches');
  });

  test('Settings, with a dropdown just changed, does not hold the update back', async ({ page }) => {
    await newOneReady(page);
    await w(page, `navigateTo('settings')`);
    expect(await page.evaluate(() => {
      const s = [...document.querySelectorAll<HTMLSelectElement>('#page-settings select[id]')].find((x) => !x.hasAttribute('onchange') && x.options.length > 1)!;
      s.selectedIndex = (s.selectedIndex + 1) % s.options.length;
      s.dispatchEvent(new Event('change', { bubbles: true }));
      return !!s;
    })).toBe(true);
    await page.waitForTimeout(6000);   // its "Saved" message is gone
    await awayFor(page, 6);
    await opensNew(page);
  });

  test('a place saved long ago is not used', async ({ page }) => {
    await onOldVersion(page);
    await page.evaluate(() => sessionStorage.setItem('cos_update_place', JSON.stringify({ at: Date.now() - 10 * 60000, from: 1, page: 'dashboard', y: 400, state: {}, drafts: { values: [['quick-add-input', 'old words']] } })));
    await page.reload();
    await started(page);
    await page.waitForTimeout(500);
    await expect(page.locator('#quick-add-input:visible')).toHaveValue('');
    expect(await page.evaluate(() => sessionStorage.getItem('cos_update_place'))).toBe(null);
  });
});

test.describe('as the app opens', () => {
  test('a page that is already the new version is not asked to update', async ({ page }) => {
    await onOldVersion(page);
    shipped = true;
    await page.reload();
    await started(page);
    expect(await pageVersion(page), 'the network gave the new page').toBe(N + 1);
    await onlyNewSaved(page);
    for (const r of [moreRow(page), popUp(page)]) await expect(r).toHaveCount(0);
  });

  test('a new student on the welcome: the new version waits until it closes', async ({ page }) => {
    shipped = false;
    stalled = new Set();
    await page.goto(`${base}/`);
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller?.state), { timeout: 20_000 }).toBe('activated');
    shipped = true;
    await lookForUpdate(page);
    await expect.poll(async () => (await workers(page))?.waiting, { timeout: 20_000 }).toBe(true);
    await noPopUp(page);
    await page.reload();
    await started(page);
    expect(await pageVersion(page)).toBe(N + 1);
    await expect(page.locator('#onboarding-backdrop')).toBeVisible();
    await page.waitForTimeout(4500);
    expect(await workers(page)).toEqual({ installing: false, waiting: true });
    await page.evaluate(() => (window as any).dismissOnboarding());
    await page.evaluate(() => document.querySelectorAll('#tour-root').forEach((t) => t.remove()));
    await onlyNewSaved(page);
  });

  test('an old page says so when the new version was already installing', async ({ page }) => {
    await onOldVersion(page);
    shipped = true;
    stalled.add('/badge-96.png');      // the install waits for this file
    await lookForUpdate(page);
    await expect.poll(() => asked.includes('/badge-96.png')).toBe(true);
    await reopenOnSlowNetwork(page);
    expect((await workers(page))!.installing).toBe(true);
    release();
    await expect(moreRow(page)).toContainText('New version', { timeout: 20_000 });
  });

  test('an old page says so when the new version was already waiting', async ({ page }) => {
    await newOneReady(page);
    await reopenOnSlowNetwork(page);
    release();
    await expect(moreRow(page)).toContainText('New version', { timeout: 10_000 });
  });

  test('closed and opened again with no network: the new version', async ({ page, context }) => {
    await newOneReady(page);
    await page.goto('about:blank');
    await page.close();
    gone = true;
    const again = await context.newPage();
    await expect.poll(async () => { await again.goto(`${base}/`).catch(() => {}); return pageVersion(again).catch(() => 0); }, { timeout: 20_000 }).toBe(N + 1);
  });

  test('a chat shared from WhatsApp is read before the new version takes over', async ({ page }) => {
    await newOneReady(page);
    await page.evaluate(() => {
      const f = document.createElement('form');
      f.method = 'POST'; f.action = './share-target'; f.enctype = 'multipart/form-data';
      const t = document.createElement('textarea'); t.name = 'text'; t.value = 'Shared words from the group';
      f.append(t); document.body.append(f); f.submit();
    });
    await page.waitForURL(/#assignments/);
    await started(page);
    expect(await pageVersion(page)).toBe(N + 1);
    await expect.poll(() => page.evaluate(() => document.querySelector('.modal-backdrop')?.textContent), { timeout: 10_000 }).toContain('Read 1 message');
    await page.waitForTimeout(4000);
    expect((await workers(page))!.waiting, 'not while the sheet is open').toBe(true);
    await page.evaluate(() => (window as any).waClose());
    await onlyNewSaved(page);
  });
});

test.describe('the line in Settings', () => {
  const openHelp = (page: Page) => w(page, `navigateTo('settings'); openSettingsSection('help')`);
  for (const [where, size] of [['phone', PHONE], ['laptop', LAPTOP]] as const) test(`${where}: up to date, no network, then a new version`, async ({ page }) => {
    await onOldVersion(page, size);
    await openHelp(page);
    await expect(line(page)).toContainText('You’re on the latest version');
    await expect(line(page)).toContainText(/Updated \d{1,2} [A-Z][a-z]{2}\. Checked just now\./);
    gone = true;
    await line(page).click();
    await expect(line(page)).toContainText('Couldn’t check for a new version');
    await expect(line(page)).toContainText('Try again');
    gone = false;
    shipped = true;
    await line(page).click();
    await expect(line(page)).toContainText('New version ready', { timeout: 20_000 });
    await expect(line(page)).toContainText('Update');
    await line(page).click();
    await opensNew(page);
    await expect(line(page)).toContainText('You’re on the latest version');
  });

  test('without its file, nothing is claimed and the app still opens', async ({ page }) => {
    await page.addInitScript((d) => { for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string); }, { ...MESSY_DESK, ...MESSY_FLAGS });
    shipped = false;
    broken = `/c${N}/app-update.js`;
    await page.goto(`${base}/`);
    await page.waitForFunction(() => !!(window as any).tabAnswer);
    await openHelp(page);
    await expect(page.locator('#st-help')).toContainText('See what’s new');
    await expect(line(page)).toBeHidden();
    await page.waitForTimeout(500);
    expect(await page.locator('.cd-say, .toast').count(), 'no message').toBe(0);
  });

  test('right after an update it is checking, not unable to', async ({ page }) => {
    await newOneReady(page);
    await openHelp(page);
    await page.addInitScript(() => new MutationObserver(() => {
      const t = document.getElementById('st-version')?.textContent;
      if (t) (window as any).__lines = [...((window as any).__lines || []), t];
    }).observe(document, { childList: true, subtree: true }));
    stalled.add('/sw.js');
    await line(page).click();
    await opensNew(page);
    await page.waitForTimeout(500);
    expect((await page.evaluate(() => (window as any).__lines)).join(' | ')).not.toContain('can’t check');
    await expect(line(page)).toContainText('Checking for a new version');
    release();
    await expect(line(page)).toContainText('latest version', { timeout: 15_000 });
  });

  test('a download that breaks says so, and the open version stays', async ({ page }) => {
    await onOldVersion(page);
    await openHelp(page);
    await expect(line(page)).toContainText('latest version');
    shipped = true;
    broken = '/badge-96.png';
    await line(page).click();
    await expect(line(page)).toContainText('Couldn’t get the new version', { timeout: 20_000 });
    broken = '';
    await line(page).click();
    await expect(line(page)).toContainText('New version ready', { timeout: 20_000 });
  });
});
