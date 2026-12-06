import { test, expect, type Page } from '@playwright/test';

// A course code two subjects share (#575, 6 Dec QA retest). Optics' class
// was replaced by Economics with the same code QA101, so both subjects are
// on the desk. An ERP photo read on this phone must put each row's counts
// on the right subject: the exact name decides, otherwise the student picks,
// and the two subjects never share one saved record.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const J = (v: unknown) => JSON.stringify(v);
const PHOTO = { name: 'erp.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };
const WEEK = {
  0: [], 3: [], 4: [], 5: [], 6: [],
  1: [{ subject: 'Audit Optics', code: 'QA101', time: '09:00', end: '10:00', type: 'Lecture' }],
  2: [{ subject: 'Audit Economics', code: 'QA101', time: '09:00', end: '10:00', type: 'Lecture' }],
};

async function open(page: Page, extra: Record<string, string> = {}) {
  await page.clock.install({ time: new Date('2026-10-16T15:00:00+05:30') });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, {
    cos_onboarding_dismissed: 'true',
    cos_onboarding_done: '1',
    cos_notified_history: J({ onb_tt_day: '2026-10-01' }),
    cos_att_v2_state: J({ mode: 'v2', decidedAt: '2026-10-01T00:00:00Z' }),
    cos_timetable_choice: J('custom'),
    cos_custom_timetable: J(WEEK),
    cos_photo_reading: 'device',
    ...extra,
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showBaselineModal === 'function');
}

// Reads `ocrText` "on this phone" (Tesseract faked) and opens the review.
async function scanOnPhone(page: Page, ocrText: string) {
  await page.evaluate((t) => {
    const w = window as any;
    w.Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: t, words: [] } }) }) };
    w.showBaselineModal(null, 'scan');
  }, ocrText);
  await page.locator('#ab-scan-file-input').setInputFiles(PHOTO);
  await page.locator('#scan-photo-anyway-btn').click();
  await expect(page.locator('#ab-review-modal-backdrop')).toBeVisible();
}

const select = (page: Page) => page.locator('#ab-review-rows-container .review-subject-select').first();
const save = (page: Page) => page.getByRole('button', { name: /Save All Baselines/ }).click();
const baselines = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance_baseline') || '{}'));

async function tally(page: Page, name: string) {
  await page.reload();
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => (window as any).navigate('subjects'));
  await page.locator('#page-subjects').getByText(name, { exact: true }).first().click();
  return page.locator('.hub-tally:visible');
}

test('the exact name decides: an "Audit Economics" row is put on Economics, not Optics', async ({ page }) => {
  await open(page);
  await scanOnPhone(page, 'Audit Economics QA101 21 7 28 75.00%');
  await expect(select(page).locator('option:checked')).toHaveText(/Audit Economics/);
  await save(page);
  await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
  const saved = await baselines(page);
  expect(Object.values(saved).map((b: any) => b.subjectName)).toEqual(['Audit Economics']);
  await expect(await tally(page, 'Audit Economics')).toHaveText('21 of 28 attended');
});

test('no name to decide: nothing is preselected and Save waits for a pick', async ({ page }) => {
  await open(page);
  await scanOnPhone(page, 'QA101 21 7 28 75.00%');
  await expect(select(page)).toHaveValue('');
  await expect(page.locator('.review-pick-hint')).toContainText('More than one subject uses QA101');
  await save(page);
  await expect(page.locator('#ab-review-modal-backdrop')).toBeVisible();
  expect(await baselines(page)).toEqual({});

  await select(page).selectOption('Audit Economics|||QA101');
  await save(page);
  await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
  expect(Object.values(await baselines(page)).map((b: any) => b.subjectName)).toEqual(['Audit Economics']);
});

test('Optics figures already saved under the code stay Optics\'; Economics gets its own record', async ({ page }) => {
  await open(page, {
    cos_attendance_baseline: J({ QA101: { subjectCode: 'QA101', subjectName: 'Audit Optics', present: 9, absent: 3, leave: 0, notEntered: 0, totalSessions: 0, figuresUpTo: '2026-10-10', updatedAt: '2026-10-10T12:00:00Z' } }),
  });
  await scanOnPhone(page, 'Audit Economics QA101 21 7 28 75.00%');
  await save(page);
  // Economics is new, so no "looks older" step compared it with Optics.
  await expect(page.locator('#ab-older-scan-backdrop')).toHaveCount(0);
  const saved = await baselines(page);
  expect(saved.QA101.subjectName).toBe('Audit Optics');
  expect(saved.QA101.present).toBe(9);
  expect(saved['Audit Economics'].present).toBe(21);
  await expect(await tally(page, 'Audit Optics')).toHaveText('9 of 12 attended');
  await expect(await tally(page, 'Audit Economics')).toHaveText('21 of 28 attended');
});

test('a code only one subject has works as before: saved under the code', async ({ page }) => {
  await open(page, {
    cos_custom_timetable: J({ 0: [], 1: [{ subject: 'Audit Optics', code: 'QA101', time: '09:00', end: '10:00', type: 'Lecture' }], 2: [], 3: [], 4: [], 5: [], 6: [] }),
  });
  await scanOnPhone(page, 'Audit Optics QA101 9 3 12 75.00%');
  await expect(select(page).locator('option:checked')).toHaveText(/Audit Optics/);
  await save(page);
  expect(Object.keys(await baselines(page))).toEqual(['QA101']);
});
