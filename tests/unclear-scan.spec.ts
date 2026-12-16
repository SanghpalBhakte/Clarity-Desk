import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';
import { stubOnlineReader } from './helpers/online-reader';
import { thisPhone } from './helpers/this-phone';

// An ERP photo read on this phone that comes out unclear (#576, 6 Dec QA
// retest): one garbled name with zero counts was offered as a routine
// review with Save. Now every-row-unsure reads say so and offer Retake,
// Read this photo online (that photo only; the choice stays "on this
// phone") or Enter manually. A read with good rows keeps the review.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const PHOTO = { name: 'erp.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };
const GARBLED = 'Rnlq Vvxw 0 0 0 0.00%';
const ONLINE_ROWS = { schedule: [{ subject: 'Optics', code: 'QA101', present: 12, absent: 3, leave: 0, notEntered: 0, totalSessions: 40, totalCount: 15, percentage: 80, isUncertain: false }] };

async function scanOnPhone(page: Page, ocrText: string, beforePhoto: () => Promise<void> = async () => {}) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS, cos_photo_reading: 'device' });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showBaselineModal === 'function');
  // Opening the sheet on its scan tab doesn't fetch scanners.js; only the
  // scan tab button does. Going offline first then worked only when the
  // service worker had cached it already (#624), so load it like the tab does.
  const scanners = page.waitForResponse(r => r.url().includes('scanners.js'));
  await page.evaluate((t) => {
    const w = window as any;
    w.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: t, words: [] } }) }) };
    w.showBaselineModal(null, 'scan');
    w.switchBaselineModalTab('scan');
  }, ocrText);
  await (await scanners).finished();
  await beforePhoto();
  await page.locator('#ab-scan-file-input').setInputFiles(PHOTO);
  await page.locator('#scan-photo-anyway-btn').click();
}

const modal = (page: Page) => page.locator('#ab-review-modal-backdrop');

test('an unclear read on this phone says so: no Save, three ways on', async ({ page }) => {
  const reader = await stubOnlineReader(page, ONLINE_ROWS);
  await scanOnPhone(page, GARBLED);
  await expect(modal(page)).toContainText('This photo didn’t read clearly');
  await expect(modal(page)).toContainText(`Reading on ${await thisPhone(page)}`);
  await expect(modal(page).getByRole('button', { name: /Save/ })).toHaveCount(0);
  await expect(modal(page).getByRole('button', { name: 'Retake the photo' })).toBeVisible();
  await expect(modal(page).getByRole('button', { name: 'Read this photo online' })).toBeVisible();
  await expect(modal(page).getByRole('button', { name: 'Enter manually' })).toBeVisible();
  expect(reader.calls).toEqual([]);
});

test('Read this photo online sends that photo once, fills the review, and keeps reading on this phone', async ({ page }) => {
  const reader = await stubOnlineReader(page, ONLINE_ROWS);
  await scanOnPhone(page, GARBLED);
  await modal(page).getByRole('button', { name: 'Read this photo online' }).click();
  await expect(modal(page)).toContainText('Review once before saving');
  await expect(modal(page).locator('.review-present').first()).toHaveValue('12');
  await expect(modal(page).getByRole('button', { name: /Save counts/ })).toBeVisible();
  expect(reader.calls.length).toBe(1);
  expect(await page.evaluate(() => localStorage.getItem('cos_photo_reading'))).toBe('device');
});

test('offline, Read this photo online is not offered', async ({ page, context }) => {
  await stubOnlineReader(page, ONLINE_ROWS);
  await scanOnPhone(page, GARBLED, () => context.setOffline(true));
  await expect(modal(page)).toContainText('This photo didn’t read clearly');
  await expect(modal(page).getByRole('button', { name: 'Read this photo online' })).toHaveCount(0);
  await expect(modal(page).getByRole('button', { name: 'Retake the photo' })).toBeVisible();
  await context.setOffline(false);
});

test('Enter manually opens Portal counts', async ({ page }) => {
  await scanOnPhone(page, GARBLED);
  await modal(page).getByRole('button', { name: 'Enter manually' }).click();
  await expect(modal(page)).toHaveCount(0);
  await expect(page.locator('#baseline-modal-backdrop')).toBeVisible();
});

test('a clear read on this phone keeps the normal review with Save counts', async ({ page }) => {
  await scanOnPhone(page, 'Optics QA101 9 2 11 81.82%');
  await expect(modal(page)).toContainText('Review once before saving');
  await expect(modal(page).getByRole('button', { name: /Save counts/ })).toBeVisible();
  await expect(modal(page)).not.toContainText('didn’t read clearly');
});

test('Retake closes this and opens the photo picker again', async ({ page }) => {
  await scanOnPhone(page, GARBLED);
  const chooser = page.waitForEvent('filechooser');
  await modal(page).getByRole('button', { name: 'Retake the photo' }).click();
  await chooser;
  await expect(page.locator('.scan-unclear')).toHaveCount(0);
});
