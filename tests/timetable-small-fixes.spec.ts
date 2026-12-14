import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// Timetable small fixes (#538): backwards class times are refused with an
// inline error, and the scan preview and save message count classes, not breaks.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

async function open(page: Page) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetableEntryModal === 'function');
}

const savedTimetable = (page: Page) => page.evaluate(() => localStorage.getItem('cos_custom_timetable'));
// A phone that never signed in asks "What are you saving?" before replacing a
// timetable that has marks. These checks are about the same semester's changes.
async function pickSameSemester(preview: ReturnType<Page['locator']>) {
  const same = preview.getByRole('radio', { name: /Changes for this semester/ });
  if (await same.count()) await same.check();
}

test('Add class: an end time at or before the start is refused inline; 11:30 to 12:30 saves', async ({ page }) => {
  await open(page);
  const before = await savedTimetable(page);
  await page.evaluate(() => (window as any).showTimetableEntryModal(1, null));
  const modal = page.locator('#tt-entry-modal-backdrop');
  await modal.locator('#tte-subject').fill('Geology');

  for (const [start, end] of [['15:00', '14:00'], ['10:00', '10:00']]) {
    await modal.locator('#tte-time').fill(start);
    await modal.locator('#tte-end').fill(end);
    await modal.getByRole('button', { name: 'Save Class' }).click();
    await expect(modal).toBeVisible();
    await expect(modal.getByText('End time must be after the start time.')).toBeVisible();
    await expect(modal.locator('#tte-subject')).toHaveValue('Geology');
    expect(await savedTimetable(page)).toBe(before);
  }

  await modal.locator('#tte-time').fill('11:30');
  await modal.locator('#tte-end').fill('12:30');
  await modal.getByRole('button', { name: 'Save Class' }).click();
  await expect(modal).toBeHidden();
  const tt = JSON.parse((await savedTimetable(page)) || '{}');
  expect(tt[1].some((c: any) => c.subject === 'Geology' && c.time === '11:30' && c.end === '12:30')).toBe(true);
});

const FIXTURE = [
  { day: 'Mon', time: '09:00', end: '10:00', subject: 'Biology', code: 'BIO', type: 'lecture' },
  { day: 'Mon', time: '10:00', end: '10:15', subject: 'Recess', code: '', type: 'lecture' },
  { day: 'Mon', time: '10:15', end: '11:15', subject: 'History', code: 'HIS', type: 'lecture' },
  { day: 'Tue', time: '09:00', end: '10:00', subject: 'Biology', code: 'BIO', type: 'lecture' },
  { day: 'Tue', time: '10:00', end: '10:15', subject: 'Recess', code: '', type: 'lecture' },
  { day: 'Tue', time: '10:15', end: '11:15', subject: 'History', code: 'HIS', type: 'lecture' },
];

test('Scan preview and save message count 4 classes, not 6, and never claim every row read clearly', async ({ page }) => {
  await open(page);
  await page.evaluate((s) => (window as any).showTimetablePreviewModal(s), FIXTURE);
  const preview = page.locator('#tt-preview-backdrop');
  await expect(preview).toContainText('4 classes and 2 breaks found');
  await expect(preview).not.toContainText('6 classes');
  await expect(preview).not.toContainText('All rows read clearly');

  await pickSameSemester(preview);
  await preview.getByRole('button', { name: /Confirm & Save Schedule|Save timetable changes/ }).click();
  // A timetable is already saved here, so the replacement is confirmed first (pre-rollout review).
  await page.locator('#app-confirm-backdrop').getByRole('button', { name: 'Replace timetable' }).click();
  await expect(preview).toBeHidden();
  await expect(page.getByText(/4 classes and 2 breaks/).first()).toBeVisible();
});

test('Scan preview: a row ending before it starts is refused inline and nothing is saved', async ({ page }) => {
  await open(page);
  const before = await savedTimetable(page);
  await page.evaluate((s) => (window as any).showTimetablePreviewModal(s), FIXTURE);
  const preview = page.locator('#tt-preview-backdrop');
  // On a phone the row's fields open with a tap (#539).
  await preview.locator('#preview-row-0 > summary').click();
  const end = preview.locator('#preview-end-0');
  await end.fill('8:00 AM');
  await end.dispatchEvent('change');
  await pickSameSemester(preview);
  await preview.getByRole('button', { name: /Confirm & Save Schedule|Save timetable changes/ }).click();
  await expect(preview).toBeVisible();
  await expect(preview.getByText(/the end time must be after the start time/)).toBeVisible();
  expect(await savedTimetable(page)).toBe(before);
});
