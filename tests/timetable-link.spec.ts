import { test, expect, type Page } from '@playwright/test';
import { deflateRawSync } from 'zlib';
import { MESSY_FLAGS } from './messy-desk.mjs';

// Timetable link (docs/superpowers/specs/2026-12-10-timetable-link.md): one
// student sends the class timetable as a link; a classmate opens it and gets
// the scan review, and nothing is saved before Save.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const NOW = '2026-12-09T12:00:00+05:30';

const LECTURE = ['10:00', '11:00', 'Data Structures', 'CS301', 'lecture', 'B-204', 'Prof. Rao', []];
const LAB_B1 = ['13:30', '15:30', 'DS Lab', 'CSL301', 'lab', 'Lab 2', 'Prof. Lab', ['B1']];
const LAB_B2 = ['13:30', '15:30', 'DS Lab', 'CSL301', 'lab', 'Lab 3', 'Prof. Lab', ['B2']];

function linkCode(t: Record<string, unknown[]>, g: string[]) {
  const json = JSON.stringify({ v: 1, d: '2026-12-03', g, t });
  return deflateRawSync(Buffer.from(json)).toString('base64url');
}

async function seed(page: Page, data: Record<string, string> = {}) {
  await page.clock.install({ time: new Date(NOW) });
  await page.addInitScript((d) => {
    // The Copy path is what these tests check; a phone's share sheet can't run headless.
    try { delete (Navigator.prototype as any).share; } catch (_) { /* not there */ }
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, data);
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable') || 'null'));
const review = (page: Page) => page.locator('#tt-preview-backdrop');

test('a new student opens a link: the review shows instead of the welcome, and Save keeps General + their lab', async ({ page }) => {
  await seed(page);
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1, LAB_B2] }, ['B1', 'B2'])}`);
  await expect(review(page)).toBeVisible();
  await expect(review(page).getByRole('heading', { name: 'Your class timetable' })).toBeVisible();
  await expect(page.getByTestId('tt-link-note')).toContainText('Shared by a classmate on 3 Dec');
  await expect(page.locator('#onboarding-backdrop')).toHaveCount(0);
  expect(page.url()).not.toContain('tt=');
  expect(await saved(page)).toBeNull();

  await review(page).locator('#tt-preview-batch-select').selectOption('B2');
  await expect(page.locator('.tt-link-miss')).toHaveCount(0);
  await review(page).getByRole('button', { name: 'Confirm & Save Schedule' }).click();
  await expect(review(page)).toBeHidden();

  const tt = await saved(page);
  // Subject names go through the same clean-up as any scan; groups and rooms must survive as sent.
  const mon = (tt[1] || []).map((c: any) => `${(c.batches || []).join()}|${c.room}`);
  expect(mon).toEqual(['|B-204', 'B2|Lab 3']);
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_profile') || '{}'));
  expect(profile.batch).toBe('B2');
  // After a link, the save toast offers no "Send" (only a photo scan does).
  await expect(page.getByRole('button', { name: 'Send to your class' })).toHaveCount(0);
});

test('a B2 student opening a link with only B1 labs is told so', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS, cos_profile: JSON.stringify({ name: 'Asha', batch: 'B2' }) });
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1] }, ['B1'])}`);
  await expect(review(page)).toBeVisible();
  await expect(page.locator('.tt-link-miss')).toContainText('This link has labs for B1 only.');
  await expect(page.getByTestId('tt-link-note')).toContainText('ask someone in B2 for their link');
});

test('a broken link shows a message and saves nothing', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS });
  await page.goto('/#tt=AAAAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.locator('.toast-line1', { hasText: 'This timetable link is broken or incomplete. Ask for it again.' })).toBeVisible();
  await expect(review(page)).toHaveCount(0);
});

test('pasting a WhatsApp message with the link opens the review (the iPhone route)', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showAddTimetableChoice === 'function');
  await page.evaluate(() => (window as any).showAddTimetableChoice());
  await page.getByRole('button', { name: 'A classmate sent a link? Paste it' }).click();
  const msg = `[03/12/26, 9:14 PM] Riya: Our class timetable for Clarity Desk. Open this to add it without scanning: https://claritydesk.web.app/#tt=${linkCode({ Tue: [LECTURE] }, [])}`;
  await page.getByTestId('wa-paste').fill(msg);
  await expect(review(page)).toBeVisible();
  await expect(page.getByTestId('wa-import-modal')).toHaveCount(0);
  await expect(review(page)).toContainText('Data Structures');
});

test('Send to your class from the Timetable page copies a link that opens on another phone', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const tt = { 0: [], 1: [
    { subject: 'Data Structures', code: 'CS301', time: '10:00', end: '11:00', type: 'lecture', batches: [], room: 'B-204', teacher: 'Prof. Rao', cid: 'secretid1' },
    { subject: 'DS Lab', code: 'CSL301', time: '13:30', end: '15:30', type: 'lab', batches: ['B1'], room: 'Lab 2', teacher: 'Prof. Lab' }
  ], 2: [], 3: [], 4: [], 5: [], 6: [] };
  await seed(page, { ...MESSY_FLAGS, cos_profile: JSON.stringify({ name: 'Riya', batch: 'B1' }), cos_user_batch: 'B1', cos_custom_timetable: JSON.stringify(tt) });
  await page.goto('/#timetable');
  await page.locator('#page-timetable .sj-manage summary').click();
  await page.getByRole('button', { name: 'Send to your class' }).click();
  const sheet = page.getByTestId('tt-send-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('It has labs for B1 only.');
  await sheet.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('.toast-line1', { hasText: 'Link copied. Paste it in your class group.' })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const url = text.slice(text.indexOf('http'));
  expect(url).toContain('#tt=');
  expect(text).not.toContain('secretid1');

  // A classmate's phone: a fresh browser with nothing saved.
  const other = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });
  const p2 = await other.newPage();
  await p2.goto(url);
  await expect(p2.locator('#tt-preview-backdrop')).toBeVisible();
  await expect(p2.locator('#tt-preview-backdrop')).toContainText('Batch B1');
  await other.close();
});

test('after a photo scan is saved, its toast sends the whole read (every lab group)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seed(page, { ...MESSY_FLAGS, cos_push_device: JSON.stringify({ prompted: true }), cos_profile: JSON.stringify({ name: 'Riya', batch: 'B1' }) });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
  await page.evaluate(() => (window as any).showTimetablePreviewModal([
    { day: 'Mon', time: '10:00', end: '11:00', subject: 'Data Structures', code: 'CS301', type: 'lecture', batches: [] },
    { day: 'Mon', time: '13:30', end: '15:30', subject: 'DS Lab', code: 'CSL301', type: 'lab', batches: ['B1'] },
    { day: 'Mon', time: '13:30', end: '15:30', subject: 'DS Lab', code: 'CSL301', type: 'lab', batches: ['B2'] }
  ], { fromScan: true }));
  await review(page).getByRole('button', { name: 'Confirm & Save Schedule' }).click();
  const saved1 = await saved(page);
  expect((saved1[1] || []).length).toBe(2);   // only B1's lab is saved on this phone
  await page.getByRole('button', { name: 'Send to your class' }).click();
  const sheet = page.getByTestId('tt-send-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.tt-send-note')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Copy link' }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const code = text.split('#tt=')[1];
  const groups = await page.evaluate(async (c) => {
    const b64 = c.replace(/-/g, '+').replace(/_/g, '/');
    const bin = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), ch => ch.charCodeAt(0));
    const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(s).text()).g;
  }, code);
  expect(groups).toEqual(['B1', 'B2']);
});

// Pre-rollout review (11 Dec 2026), demo timetable: the B1 student saves
// General + Lab 1, and a B2 classmate opening the post-scan toast link
// reviews and saves General + Lab 2. The link holds no marks, name or ids.
test('demo timetable: B1 keeps General + Lab 1, the toast link gives a B2 classmate General + Lab 2', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seed(page, {
    ...MESSY_FLAGS, cos_push_device: JSON.stringify({ prompted: true }),
    cos_profile: JSON.stringify({ name: 'Riya', batch: 'B1' }),
    cos_attendance: JSON.stringify({ '2026-12-07': { CN201_1015: 'attended' } }),
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
  await page.evaluate(() => (window as any).showTimetablePreviewModal([
    { day: 'Mon', time: '09:00', end: '10:00', subject: 'Database Management Systems', code: 'DBMS202', room: 'B-101', type: 'lecture', batches: [] },
    { day: 'Mon', time: '10:15', end: '11:15', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture', batches: [] },
    { day: 'Mon', time: '11:30', end: '13:00', subject: 'Computer Networks Lab', code: 'CN201', room: 'Lab 1', type: 'lab', batches: ['B1'] },
    { day: 'Mon', time: '11:30', end: '13:00', subject: 'Computer Networks Lab', code: 'CN201', room: 'Lab 2', type: 'lab', batches: ['B2'] },
    { day: 'Tue', time: '14:00', end: '15:00', subject: 'Probability and Statistics', code: 'PS203', room: 'A-205', type: 'lecture', batches: [] },
    { day: 'Fri', time: '09:30', end: '10:30', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture', batches: [] },
  ], { fromScan: true }));
  await review(page).locator('#tt-preview-batch-select').selectOption('B1');
  await review(page).getByRole('button', { name: 'Confirm & Save Schedule' }).click();
  await expect(review(page)).toBeHidden();
  const mine = await saved(page);
  expect((mine[1] || []).map((c: any) => `${(c.batches || []).join()}|${c.room}`)).toEqual(['|B-101', '|A-204', 'B1|Lab 1']);

  await page.getByRole('button', { name: 'Send to your class' }).click();
  await page.getByTestId('tt-send-sheet').getByRole('button', { name: 'Copy link' }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const url = text.slice(text.indexOf('http'));
  const payload = await page.evaluate(async (c) => {
    const b64 = c.replace(/-/g, '+').replace(/_/g, '/');
    const bin = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), ch => ch.charCodeAt(0));
    const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(s).text();
  }, url.split('#tt=')[1]);
  expect(Object.keys(JSON.parse(payload)).sort()).toEqual(['d', 'g', 't', 'v']);
  expect(payload).not.toMatch(/Riya|attended|cid|CN201_1015/);

  // The B2 classmate's phone: a fresh browser with nothing saved.
  const other = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });
  const p2 = await other.newPage();
  await p2.goto(url);
  const r2 = p2.locator('#tt-preview-backdrop');
  await expect(r2).toBeVisible();
  await r2.locator('#tt-preview-batch-select').selectOption('B2');
  await r2.getByRole('button', { name: 'Confirm & Save Schedule' }).click();
  await expect(r2).toBeHidden();
  const theirs = await p2.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable') || 'null'));
  expect((theirs[1] || []).map((c: any) => `${(c.batches || []).join()}|${c.room}`)).toEqual(['|B-101', '|A-204', 'B2|Lab 2']);
  expect((theirs[5] || []).map((c: any) => `${c.time}|${c.room}`)).toEqual(['09:30|A-204']);
  await other.close();
});

// Opening a link takes #tt= out of the address, so the in-app browser card's two
// ways out used to point at an empty app. The card is hidden while the review is
// open, so a student meets it after Save or Cancel: both must carry the timetable.
const INSTAGRAM_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A145F Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 312.0.0.34.111 Android';

test.describe('inside Instagram', () => {
  test.use({ userAgent: INSTAGRAM_ANDROID });
  const inAppCard = (page: Page) => page.locator('#inapp-banner');
  const chromeLink = (page: Page) => inAppCard(page).getByRole('link', { name: 'Open in Chrome' });

  for (const [how, button] of [['saving', 'Confirm & Save Schedule'], ['cancelling', 'Cancel']]) {
    test(`after ${how}, Open in Chrome and Copy link still carry the timetable`, async ({ page, context, browser, baseURL }) => {
      await context.grantPermissions(['clipboard-read', 'clipboard-write']);
      const code = linkCode({ Mon: [LECTURE, LAB_B1, LAB_B2] }, ['B1', 'B2']);
      await seed(page, { cos_push_device: JSON.stringify({ prompted: true }) });
      await page.goto(`/#tt=${code}`);
      await expect(review(page)).toBeVisible();
      await review(page).getByRole('button', { name: button, exact: true }).click();
      await page.clock.runFor(1500);
      await expect(inAppCard(page)).toBeVisible();

      // Android reads the options after the last '#'; everything before it is the page to open.
      const intent = await chromeLink(page).getAttribute('href') || '';
      const cut = intent.lastIndexOf('#');
      expect(intent.slice(cut)).toBe('#Intent;scheme=https;package=com.android.chrome;end');
      expect(intent.slice(0, cut)).toBe(`intent://${new URL(baseURL!).host}/#tt=${code}`);

      await inAppCard(page).getByRole('button', { name: 'Copy link' }).click();
      await expect(page.locator('.toast-line1', { hasText: 'Link copied. Paste it into Chrome or Safari.' })).toBeVisible();
      const url = await page.evaluate(() => navigator.clipboard.readText());
      expect(url).toBe(`${baseURL}/#tt=${code}`);

      // Chrome has its own empty storage: the copied link must bring the timetable there.
      const chrome = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });
      const p2 = await chrome.newPage();
      await p2.goto(url);
      await expect(p2.locator('#tt-preview-backdrop')).toContainText('Data Structures Lab');
      await chrome.close();
    });
  }

  test('a link opened while the card is already showing updates the card', async ({ page }) => {
    await seed(page, { ...MESSY_FLAGS });
    await page.goto('/');
    await page.clock.runFor(1500);
    await expect(chromeLink(page)).toHaveAttribute('href', /\/#dashboard#Intent;/);
    const code = linkCode({ Tue: [LECTURE] }, []);
    await page.evaluate((c) => { window.location.hash = `tt=${c}`; }, code);
    await expect(review(page)).toBeVisible();
    await expect(page.locator('#inapp-banner a')).toHaveAttribute('href', new RegExp(`/#tt=${code}#Intent;`));
  });

  test('a broken link is not carried along', async ({ page }) => {
    await seed(page, { ...MESSY_FLAGS });
    await page.goto('/#tt=AAAAAAAAAAAAAAAAAAAAAAAA');
    await page.clock.runFor(1500);
    await expect(chromeLink(page)).not.toHaveAttribute('href', /tt=/);
  });
});
