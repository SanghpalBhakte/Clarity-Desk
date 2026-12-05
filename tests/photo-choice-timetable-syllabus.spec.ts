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
  await expect(preview).toContainText(`Read on ${device}.`);
  await expect(preview).not.toContainText('couldn\'t be reached');
  await expect(preview.locator('input[id^="preview-subject-"]').first()).toBeEditable();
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
