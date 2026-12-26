import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';
import { stubOnlineReader } from './helpers/online-reader';
import { thisPhone } from './helpers/this-phone';

// Photo choice for ERP scans (#540): before the first photo the student picks
// Read on this phone (nothing leaves the phone), Read online (the photo goes
// to Clarity Desk's reader online) or Type the numbers (Portal counts). The
// choice is remembered on this device and changeable in Settings.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

// A real screenshot is not needed: Tesseract is faked (window.Tesseract set
// first, so it is never downloaded) and the tiny photo is waved through the
// photo check, so the test is about where the photo goes, not how well it is read.
const PHOTO = { name: 'erp.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };
const ONLINE_ROWS = { schedule: [{ subject: 'Optics', code: 'QA101', present: 12, absent: 3, leave: 0, notEntered: 0, totalSessions: 40, totalCount: 15, percentage: 80, isUncertain: false }] };

async function open(page: Page, extra: Record<string, string> = {}) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS, ...extra });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showBaselineModal === 'function');
  await page.evaluate(() => {
    const w = window as any;
    w.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: 'Optics QA101 9 2 11 81.82%', words: [] } }) }) };
    w.showBaselineModal(null, 'scan');
  });
  await expect(page.locator('#ab-scan-section')).toBeVisible();
}

// The 1x1 photo is too small for the photo check; carry on past it.
const scanAnyway = (page: Page) => page.locator('#scan-photo-anyway-btn').click();

const choose = async (page: Page, name: string) => {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#ab-photo-choice').getByRole('button', { name }).click();
  await (await chooser).setFiles(PHOTO);
  await scanAnyway(page);
};

test('first ERP scan asks how to read the photo; the picker never claims local-only reading', async ({ page }) => {
  await open(page);
  const choice = page.locator('#ab-photo-choice');
  await expect(choice).toBeVisible();
  await expect(choice.getByRole('button', { name: `Read on ${await thisPhone(page)}`, exact: false })).toBeVisible();
  await expect(choice.getByRole('button', { name: /Read online/ })).toContainText('Your photo is sent to Clarity Desk’s reader online, which uses Google Gemini, Groq, Cloudflare or OpenRouter');
  await expect(choice.getByRole('button', { name: /Type the numbers/ })).toBeVisible();
  await expect(page.locator('#ab-scan-zone')).toBeHidden();
  await expect(page.locator('#ab-scan-section')).not.toContainText(/scanned locally|PDF exports/i);
  await expect(page.locator('#ab-scan-file-input')).toHaveAttribute('accept', 'image/*');
});

test('Read on this phone sends nothing to the online reader and still reaches an editable review', async ({ page }) => {
  const reader = await stubOnlineReader(page, ONLINE_ROWS);
  await open(page);
  const device = await thisPhone(page);
  await choose(page, `Read on ${device}`);
  const review = page.locator('#ab-review-modal-backdrop');
  await expect(review).toBeVisible();
  await expect(review).toContainText(`Read on ${device}. Check each number against your photo before saving.`);
  await expect(review.locator('.review-present').first()).toBeEditable();
  expect(reader.calls).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem('cos_photo_reading'))).toBe('device');

  // Remembered: the next scan goes straight to the picker, with the on-phone note.
  await page.evaluate(() => { document.getElementById('ab-review-modal-backdrop')?.remove(); (window as any).showBaselineModal(null, 'scan'); });
  await expect(page.locator('#ab-photo-choice')).toBeHidden();
  await expect(page.locator('#ab-scan-zone')).toBeVisible();
  await expect(page.locator('#ab-photo-note')).toContainText(`Your photo stays on ${device}.`);
});

test('Read online fills the review from the online reader', async ({ page }) => {
  const reader = await stubOnlineReader(page, ONLINE_ROWS);
  await open(page);
  await choose(page, 'Read online');
  const review = page.locator('#ab-review-modal-backdrop');
  await expect(review).toBeVisible();
  await expect(review.locator('.review-present').first()).toHaveValue('12');
  await expect(review.locator('.review-absent').first()).toHaveValue('3');
  await expect(review).not.toContainText(`Read on ${await thisPhone(page)}.`);
  expect(reader.calls.length).toBeGreaterThan(0);
  expect(await page.evaluate(() => localStorage.getItem('cos_photo_reading'))).toBe('online');
});

test('Read online while offline reads on this phone and says so', async ({ page, context }) => {
  const reader = await stubOnlineReader(page, ONLINE_ROWS);
  await open(page, { cos_photo_reading: 'online' });
  await expect(page.locator('#ab-photo-note')).toContainText('sent to Clarity Desk’s reader online');
  await context.setOffline(true);
  await page.setInputFiles('#ab-scan-file-input', PHOTO);
  await scanAnyway(page);
  const review = page.locator('#ab-review-modal-backdrop');
  await expect(review).toContainText(`You’re offline, so this photo was read on ${await thisPhone(page)} instead of online.`);
  await expect(review.locator('.review-present').first()).toBeEditable();
  expect(reader.calls).toEqual([]);
  await context.setOffline(false);
});

test('Type the numbers opens Portal counts and remembers nothing', async ({ page }) => {
  await open(page);
  await page.locator('#ab-photo-choice').getByRole('button', { name: /Type the numbers/ }).click();
  await expect(page.locator('#ab-manual-section')).toBeVisible();
  await expect(page.locator('#ab-present')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('cos_photo_reading'))).toBeNull();
});

test('Change shows the choice again; Settings shows it and can change it', async ({ page }) => {
  await open(page, { cos_photo_reading: 'device' });
  await page.locator('#ab-photo-note').getByRole('button', { name: 'Change' }).click();
  await expect(page.locator('#ab-photo-choice')).toBeVisible();
  await page.evaluate(() => { document.getElementById('baseline-modal-backdrop')?.remove(); (window as any).navigateTo('settings'); (window as any).openSettingsSection('data'); });

  const sel = page.locator('#s-photo-reading');
  await expect(sel).toHaveValue('device');
  await sel.selectOption('online');
  await expect(page.locator('#st-data .st-saved')).toContainText('Saved');
  await expect(page.locator('#s-photo-reading-sub')).toContainText('sent to Clarity Desk’s reader online');
  expect(await page.evaluate(() => localStorage.getItem('cos_photo_reading'))).toBe('online');
  await page.reload();
  await expect(page.locator('#s-photo-reading')).toHaveValue('online');
});
