import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';
import { stubOnlineReader } from './helpers/online-reader';
import { thisPhone } from './helpers/this-phone';

// Timetable and syllabus photos follow the same photo choice as the ERP scan
// (#543): asked before the first photo if not chosen yet; Read on this phone
// sends nothing to the online reader and still reaches an editable preview.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const PHOTO = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };

// What Tesseract would read off a printed weekly grid: times across the top,
// a day per row, one subject per cell (word boxes like verify_timetable_structure).
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const SLOTS = ['10:00 - 11:00', '11:00 - 12:00', '12:00 - 13:00'];
const SUBJECTS = ['Physics', 'Chemistry', 'Biology'];
function gridOcr() {
  const w = (text: string, x0: number, y0: number, x1: number, y1: number) => ({ text, bbox: { x0, y0, x1, y1 }, confidence: 92 });
  const words = SLOTS.map((t, i) => w(t, 150 + i * 160, 30, 260 + i * 160, 60));
  DAYS.forEach((d, r) => {
    const y = 100 + r * 60;
    words.push(w(d, 20, y, 110, y + 25));
    SUBJECTS.forEach((s, c) => words.push(w(SUBJECTS[(c + r) % 3], 150 + c * 160, y, 250 + c * 160, y + 20)));
  });
  return { text: words.map((x) => x.text).join(' '), words };
}
// A read the phone is sure of: two clean columns on three days, every word clear.
function sureOcr() {
  const w = (text: string, x0: number, y0: number, x1: number, y1: number) => ({ text, bbox: { x0, y0, x1, y1 }, confidence: 95 });
  const words = [w('10:00 - 11:00', 150, 30, 280, 60), w('11:00 - 12:00', 450, 30, 580, 60)];
  [['Mon', 'Database', 'Systems', 'Operating', 'Systems'], ['Tue', 'Computer', 'Networks', 'Machine', 'Learning'],
    ['Wed', 'Data', 'Structures', 'Software', 'Engineering']].forEach(([d, a1, a2, b1, b2], r) => {
    const y = 100 + r * 100;
    words.push(w(d, 20, y, 60, y + 30), w(a1, 160, y, 220, y + 20), w(a2, 225, y, 280, y + 20), w(b1, 460, y, 520, y + 20), w(b2, 525, y, 585, y + 20));
  });
  return { text: words.map((x) => x.text).join(' '), words };
}
const SYLLABUS_TEXT = 'Unit 1: ER model\nNormalization - 10 marks\nIndexing and hashing\nTransactions (High)';

async function open(page: Page, extra: Record<string, string> = {}) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS, ...extra });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).triggerTimetableImport === 'function');
}

// Tesseract is faked (window.Tesseract set first, so it is never downloaded).
const fakeTesseract = (page: Page, data: unknown) => page.evaluate((d) => {
  (window as any).Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: d }) }) };
}, data);

const pickFrom = async (page: Page, click: () => Promise<void>) => {
  const chooser = page.waitForEvent('filechooser');
  await click();
  await (await chooser).setFiles(PHOTO);
  await page.locator('#scan-photo-anyway-btn').click();   // the 1x1 photo is too small for the photo check
};

test('first timetable photo asks the choice; Read on this phone sends nothing and reaches an editable preview', async ({ page }) => {
  const reader = await stubOnlineReader(page, { schedule: [] });
  await open(page);
  await fakeTesseract(page, gridOcr());
  await page.evaluate(() => (window as any).triggerTimetableImport());
  const sheet = page.locator('#photo-choice-backdrop');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: /Type it in/ })).toBeVisible();
  await expect(sheet).toContainText('Your photo is sent to Clarity Desk’s reader online');

  const device = await thisPhone(page);
  await pickFrom(page, () => sheet.getByRole('button', { name: `Read on ${device}`, exact: false }).click());
  const preview = page.locator('#tt-preview-backdrop');
  await expect(preview).toBeVisible({ timeout: 20_000 });
  await expect(preview).toContainText(`Read on ${device}, so give it a look.`);
  await expect(preview).not.toContainText('couldn\'t be reached');
  await preview.locator('.ttp-wk-b').first().click();
  await expect(preview.locator('input[id^="preview-subject-"], [data-row]').first()).toBeEnabled();
  expect(reader.calls).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('cos_photo_reading'))).toBe('device');
});

test('timetable with Read online already chosen goes straight to the picker and uses the online reader', async ({ page }) => {
  const reader = await stubOnlineReader(page, { schedule: [{ day: 'Mon', time: '10:00', end: '11:00', subject: 'Optics', code: 'QA101', type: 'lecture' }] });
  await open(page, { cos_photo_reading: 'online' });
  // A first pass the phone can't make sense of, so the online reader is asked.
  await fakeTesseract(page, { text: '', words: [] });
  await pickFrom(page, () => page.evaluate(() => (window as any).triggerTimetableImport()));
  await expect(page.locator('#photo-choice-backdrop')).toHaveCount(0);
  await expect(page.locator('#tt-preview-backdrop')).toBeVisible({ timeout: 20_000 });
  expect(reader.calls.length).toBeGreaterThan(0);
});

// 2026-12-25: a clear timetable the phone read "confidently" but wrongly was
// saved without the online reader ever being asked.
test('timetable with Read online uses the online answer even when the phone read looks good', async ({ page }) => {
  const reader = await stubOnlineReader(page, { schedule: [{ day: 'Mon', time: '10:00', end: '11:00', subject: 'Optics', code: 'QA101', type: 'lecture' }] });
  await open(page, { cos_photo_reading: 'online' });
  await fakeTesseract(page, sureOcr());
  await pickFrom(page, () => page.evaluate(() => (window as any).triggerTimetableImport()));
  const preview = page.locator('#tt-preview-backdrop');
  await expect(preview).toBeVisible({ timeout: 20_000 });
  await expect(preview.locator('.ttp-wk-b')).toHaveCount(1);
  await expect(preview.getByRole('button', { name: /^Monday, 10:00 to 11:00 AM, Optics/ })).toBeVisible();
  await expect(preview).toContainText('Check it against your timetable.');   // the online read's line, not the phone's
  expect(reader.calls.length).toBe(1);
});

test('timetable read online whose lines could not check the times: the review says to check class times', async ({ page }) => {
  // The drawn table has two class columns; the answer puts a class in a third.
  await stubOnlineReader(page, {
    periods: [1, 2, 3].map((n) => ({ n, start: `${n}:00 PM`, end: `${n + 1}:00 PM` })),
    schedule: ['Mon', 'Tue', 'Wed', 'Thu'].map((day) => ({ day, periods: [3], entries: [{ subject: 'Optics', code: 'QA101', type: 'lecture' }] })),
  });
  await open(page, { cos_photo_reading: 'online' });
  await fakeTesseract(page, { text: '', words: [] });
  const drawn = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 1600;
    c.height = 1000;
    const x = c.getContext('2d')!;
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 1600, 1000);
    x.fillStyle = '#000';
    [100, 400, 900, 1400].forEach((at) => x.fillRect(at, 100, 4, 754));
    [100, 250, 400, 550, 700, 850].forEach((at) => x.fillRect(100, at, 1304, 4));
    x.font = '40px sans-serif';
    for (let r = 0; r < 5; r++) [140, 500, 1000].forEach((at) => x.fillText('Class', at, 190 + r * 150));
    return c.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await page.evaluate(() => (window as any).triggerTimetableImport());
  await (await chooser).setFiles({ name: 'table.png', mimeType: 'image/png', buffer: Buffer.from(drawn, 'base64') });
  const preview = page.locator('#tt-preview-backdrop'), anyway = page.locator('#scan-photo-anyway-btn');
  await expect(preview.or(anyway)).toBeVisible({ timeout: 20_000 });
  if (await anyway.isVisible()) await anyway.click();
  await expect(preview).toBeVisible({ timeout: 20_000 });
  await expect(preview).toContainText('Some table lines were hard to see, so check the times.');
  await expect(preview).not.toContainText('read this one');
  await expect(preview.locator('.ttp-wk-b')).toHaveCount(4);
});

test('timetable with Read online while offline: the phone reads it, nothing is sent, and the review says to check it well', async ({ page, context }) => {
  const reader = await stubOnlineReader(page, { schedule: [] });
  await open(page, { cos_photo_reading: 'online' });
  await fakeTesseract(page, sureOcr());
  await pickFrom(page, async () => {
    const ocr = page.waitForResponse((r) => r.url().includes('timetable-ocr.js'));
    await page.evaluate(() => (window as any).triggerTimetableImport());
    await (await ocr).finished();
    await context.setOffline(true);
  });
  const preview = page.locator('#tt-preview-backdrop');
  await expect(preview).toBeVisible({ timeout: 20_000 });
  await expect(preview).toContainText(/Only this \w+ read this one, so check it well\./);
  await expect(preview.locator('.ttp-wk-b')).toHaveCount(6);
  expect(reader.calls).toEqual([]);
  await context.setOffline(false);
});

test('timetable: Type it in opens Add class and remembers nothing', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as any).triggerTimetableImport());
  await page.locator('#photo-choice-backdrop').getByRole('button', { name: /Type it in/ }).click();
  await expect(page.locator('#tt-entry-modal-backdrop')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('cos_photo_reading'))).toBeNull();
});

test('syllabus photo with Read on this phone sends nothing and reaches an editable preview', async ({ page }) => {
  const reader = await stubOnlineReader(page, { schedule: [] });
  await open(page);
  await fakeTesseract(page, { text: SYLLABUS_TEXT, words: [] });
  await page.evaluate(() => (window as any).showSyllabusPasteModal('DBMS'));
  const device = await thisPhone(page);
  await page.waitForFunction(() => typeof (window as any).chooseSyllabusScanFile === 'function');
  await page.evaluate(() => (window as any).chooseSyllabusScanFile());
  const sheet = page.locator('#photo-choice-backdrop');
  await expect(sheet.getByRole('button', { name: /Type or paste the topics/ })).toBeVisible();
  await pickFrom(page, () => sheet.getByRole('button', { name: `Read on ${device}`, exact: false }).click());

  const body = page.locator('#syl-paste-body');
  await expect(body).toContainText('4 topics to add', { timeout: 20_000 });
  await expect(body).toContainText(`Read on ${device} from your photo.`);
  await expect(body.locator('.syl-pv-title').first()).toBeEditable();
  expect(reader.calls).toEqual([]);
});

test('no picker claims local-only reading when the choice is Read online', async ({ page }) => {
  await open(page, { cos_photo_reading: 'online' });
  await page.evaluate(() => (window as any).showBaselineModal(null, 'scan'));
  await expect(page.locator('#ab-photo-note')).toContainText('sent to Clarity Desk’s reader online');
  // What the student can see (the hidden choice list still holds both options).
  await expect(page.locator('#ab-scan-section')).not.toContainText(/stays on|locally/i, { useInnerText: true });
});
