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

  await preview.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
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
  await preview.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
  await expect(preview).toBeVisible();
  await expect(preview.getByText(/the end time must be after the start time/)).toBeVisible();
  expect(await savedTimetable(page)).toBe(before);
});

// Timetable opens on today, and shows a task due that day under its class.
const cls = (subject: string, code: string, time: string, end: string, type = 'lecture') => ({ subject, code, time, end, type, batches: [] });
const WEEK_DAY = [cls('Data Structures', 'DS', '09:00', '10:00'), cls('Biology', 'BIO', '11:00', '12:00'), cls('Data Structures', 'DS', '14:00', '15:00'),
  { time: '16:00', end: '17:00', type: 'lecture', batches: [] }];   // a saved class with no name must not break the page or take tasks with no subject
const due = (id: string, title: string, dueDate: string, subject: string, status = 'pending') => ({ id, subject, title, taskType: 'assignment', dueDate, priority: 'medium', status });

// 2026-09-24 is a Thursday.
async function openWeek(page: Page, tasks: unknown[] = []) {
  await page.clock.install({ time: new Date('2026-09-24T12:30:00+05:30') });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, JSON.stringify(v));
  }, {
    cos_onboarding_dismissed: true, cos_onboarding_done: 1, cos_profile: { name: 'Riya' }, cos_custom_tasks: tasks,
    cos_custom_timetable: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map(d => [d, WEEK_DAY])), cos_notified_history: { onb_tt_day: '2026-09-20' },
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).setTTDay === 'function');
}
const nav = (page: Page, name: string) => page.locator(`.bottom-nav-item[data-nav="${name}"]`).click();
const shownDay = (page: Page) => page.locator('#page-timetable .tt-tab.active .tt-tab-d');

test('Timetable opens on today again after another day was picked; Back and the Calendar keep their day', async ({ page }) => {
  await openWeek(page);
  await nav(page, 'timetable');
  await expect(shownDay(page)).toHaveText('Thu');
  await page.locator('#page-timetable .tt-tab', { hasText: 'Fri' }).click();
  await expect(shownDay(page)).toHaveText('Fri');

  // Into a subject and back with the phone's Back button: still Friday.
  await page.locator('#page-timetable .tt-subject').first().click();
  await expect(page.locator('#page-subjects')).toBeVisible();
  await page.goBack();
  await expect(shownDay(page)).toHaveText('Fri');

  // The app's own Back keeps it too.
  await page.locator('#page-timetable .tt-subject').first().click();
  await expect(page.locator('#page-subjects')).toBeVisible();
  await page.evaluate(() => (window as any).navigateBack());
  await expect(shownDay(page)).toHaveText('Fri');

  // From the navigation, and from a reminder's link, it is today.
  await nav(page, 'dashboard');
  await nav(page, 'timetable');
  await expect(shownDay(page)).toHaveText('Thu');
  await page.locator('#page-timetable .tt-tab', { hasText: 'Fri' }).click();
  await nav(page, 'dashboard');
  await page.evaluate(() => { location.hash = '#timetable'; });
  await expect(page.locator('#page-timetable')).toBeVisible();
  await expect(shownDay(page)).toHaveText('Thu');

  // A class opened from the Calendar shows its own day.
  await nav(page, 'dashboard');
  await page.evaluate(() => (window as any).calOpenItem('class', '1'));
  await expect(shownDay(page)).toHaveText('Mon');
});

test('A pending task shows once, under its class, on the day it is due, and opens the task', async ({ page }) => {
  await openWeek(page, [
    due('t1', 'DS worksheet', '2026-09-24', 'Data Structures'),
    due('t2', 'DS quiz', '2026-09-24', 'DS'),
    due('t3', 'Cell diagram', '2026-09-25', 'Biology'),
    due('t4', 'Finished sheet', '2026-09-24', 'Biology', 'submitted'),
    due('t5', 'Buy pens', '2026-09-24', 'General'),
    due('t6', 'No subject', '2026-09-24', ''),
  ]);
  await nav(page, 'timetable');
  const lines = page.locator('#page-timetable .tt-due');
  await expect(lines).toHaveCount(1);
  await expect(lines).toHaveText(/DS worksheet\s*due\s*· \+1 more/);
  await expect(page.locator('#page-timetable .tt-entry').first().locator('.tt-due')).toHaveCount(1);
  expect((await lines.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await page.locator('#page-timetable .tt-tab', { hasText: 'Fri' }).click();
  await expect(lines).toHaveText(/Cell diagram\s*due/);
  await lines.click();
  await expect(page.locator('#ac-t3')).toBeVisible();
});

test('Timetable marks: nothing looks chosen before it is marked; a mark made on Today shows as one filled answer', async ({ page }) => {
  await openWeek(page);
  await nav(page, 'timetable');
  const look = (name: string) => page.locator(`#page-timetable .tt-att .btn[aria-label^="${name}"]`).nth(1)
    .evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, border: s.borderTopColor, color: s.color }; });
  const clear = 'rgba(0, 0, 0, 0)';
  const present = await look('Present');
  expect(present).toMatchObject({ bg: clear, border: clear });
  expect(await look('Absent'), 'both answers look the same').toEqual(present);

  // Biology (11:00 to 12:00) has ended: mark it on Today.
  await page.evaluate(() => { const w = window as any; w.navigate('dashboard'); w.setAttendance('2026-09-24', 'BIO_1100', 'attended'); });
  await nav(page, 'timetable');
  await expect(page.locator('#page-timetable .tt-att .btn[aria-label^="Present"]').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await look('Present')).bg).not.toBe(clear);
  await expect.poll(async () => (await look('Absent')).bg).toBe(clear);
});
