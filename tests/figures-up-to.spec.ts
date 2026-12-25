import { test, expect, type Page } from '@playwright/test';
import { said } from './helpers/undo';

// "Figures up to" on ERP scans and Portal counts (#536, master QA handoff,
// 5 Dec 2026). Each saved scan carries the last day its numbers include;
// marks for classes after it count on top, and the numbers survive a reload.
// Friday 16 Oct 2026, 3 pm: every class on the Friday timetable has ended.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const NOW = '2026-10-16T15:00:00+05:30';
const FRI = '2026-10-16';
const J = (v: unknown) => JSON.stringify(v);
// Timetable 1 (Friday) from the handoff, plus Applied Statistics.
const FRIDAY = [
  { subject: 'Discrete Mathematics', code: 'CD101', time: '09:00', end: '10:00', type: 'Lecture' },
  { subject: 'Recess', time: '10:00', end: '10:15', type: 'Break' },
  { subject: 'Computer Networks Laboratory', code: 'CD102', time: '10:15', end: '12:15', type: 'Lab' },
];
const ERP_A = [
  { subject: 'Discrete Mathematics', code: 'CD101', present: 18, absent: 6, leave: 0, notEntered: 0, totalSessions: 60 },
  { subject: 'Computer Networks Laboratory', code: 'CD102', present: 7, absent: 3, leave: 0, notEntered: 0, totalSessions: 30 },
];

async function openDesk(page: Page, friday = FRIDAY) {
  await page.clock.install({ time: new Date(NOW) });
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
    cos_custom_timetable: J({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: friday, 6: [] }),
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showAttendanceScanReviewModal === 'function');
}

// Saves the rows through the ERP scan review, with its Figures-up-to day.
async function saveScan(page: Page, rows: object[], upTo: string) {
  await page.evaluate((r) => (window as any).showAttendanceScanReviewModal(r), rows);
  const field = page.locator('#ab-review-figures-up-to');
  await expect(field).toBeVisible();
  await field.fill(upTo);
  await page.getByRole('button', { name: /Save counts/ }).click();
  await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
}

// "N of M attended" on a subject's page, read fresh after a reload.
async function expectTally(page: Page, name: string, text: string) {
  await page.reload();
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => (window as any).navigate('subjects'));
  await page.locator('#page-subjects').getByText(name, { exact: true }).first().click();
  await expect(page.locator('.hub-tally:visible')).toHaveText(text);
}

// "75% overall" on the Subjects list, after a reload.
async function expectOverall(page: Page, text: string) {
  await page.reload();
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => (window as any).navigate('subjects'));
  await expect(page.locator('#page-subjects')).toContainText(text);
}

test('Review shows Figures up to: yesterday for an ERP scan, today for Portal counts, and a blank date is not saved', async ({ page }) => {
  await openDesk(page);
  await page.evaluate((r) => (window as any).showAttendanceScanReviewModal(r), ERP_A);
  const scanField = page.locator('#ab-review-figures-up-to');
  await expect(page.getByText('Figures up to', { exact: true })).toBeVisible();
  await expect(scanField).toHaveValue('2026-10-15');
  await expect(scanField).toHaveAttribute('max', FRI);

  await scanField.fill('');
  await page.getByRole('button', { name: /Save counts/ }).click();
  await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(1);
  await expect(scanField).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => localStorage.getItem('cos_attendance_baseline'))).toBeNull();

  await scanField.fill('2026-10-14');
  await page.getByRole('button', { name: /Save counts/ }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance_baseline') || '{}'));
  expect(saved.CD101.figuresUpTo).toBe('2026-10-14');
  expect(saved.CD102.figuresUpTo).toBe('2026-10-14');

  await page.evaluate(() => (window as any).showBaselineModal(null, 'manual'));
  await expect(page.locator('#ab-figures-up-to')).toHaveValue(FRI);
});

test('0/0 scan up to yesterday + Present today shows 1/1 after reload', async ({ page }) => {
  await openDesk(page, [{ subject: 'Applied Statistics', code: 'CD103', time: '09:00', end: '10:00', type: 'Lecture' }]);
  await saveScan(page, [{ subject: 'Applied Statistics', code: 'CD103', present: 0, absent: 0, leave: 0, notEntered: 0, totalSessions: 0 }], '2026-10-15');
  await page.evaluate((d) => (window as any).setAttendance(d, 'CD103_0900', 'attended'), FRI);
  await expect.poll(async () => (await said(page)).line1, { timeout: 20_000 }).toContain('Present');   // after "Attendance saved", which holds an Undo
  expect((await said(page)).line2).not.toContain('in your ERP figures');
  await expectTally(page, 'Applied Statistics', '1 of 1 attended');
});

test('ERP A up to yesterday + Mark all 2 ended classes Present: 19/25, 8/11, overall 27/36 after reload', async ({ page }) => {
  await openDesk(page);
  await saveScan(page, ERP_A, '2026-10-15');
  await page.evaluate((d) => (window as any).markEndedPresent(d), FRI);
  await expect.poll(async () => (await said(page)).line1, { timeout: 20_000 }).toBe('2 classes marked Present');
  expect((await said(page)).line2).not.toContain('in your ERP figures');
  await expectTally(page, 'Discrete Mathematics', '19 of 25 attended');
  await expectTally(page, 'Computer Networks', '8 of 11 attended');
  await expectOverall(page, '75% overall');   // 27/36 = 75.00%
});

test('ERP A up to today: the marks are already in the figures, totals stay, and the toast says so', async ({ page }) => {
  await openDesk(page);
  await saveScan(page, ERP_A, FRI);
  await page.evaluate((d) => (window as any).markEndedPresent(d), FRI);
  // The message before it may still be fading out, so look for this one.
  await expect(page.locator('.toast-line1', { hasText: '2 classes marked Present' })).toBeVisible();
  await expect(page.locator('.toast-line2')).toHaveText('Already in your ERP figures (up to 16 Oct)');
  await expectTally(page, 'Discrete Mathematics', '18 of 24 attended');
  await expectTally(page, 'Computer Networks', '7 of 10 attended');
  await expectOverall(page, '73% overall');   // 25/34 = 73.53%
});

test('A scan saved before this change keeps its numbers (save-time rule)', async ({ page }) => {
  await openDesk(page);
  // Saved at 11 am Friday without a date: both classes started before that, so both are inside it.
  await page.evaluate(() => {
    const b = (name: string, code: string, present: number, absent: number) => ({ subjectName: name, subjectCode: code, present, absent, leave: 0, notEntered: 0, totalSessions: 60, updatedAt: '2026-10-16T05:30:00.000Z' });
    localStorage.setItem('cos_attendance_baseline', JSON.stringify({ CD101: b('Discrete Mathematics', 'CD101', 18, 6), CD102: b('Computer Networks Laboratory', 'CD102', 7, 3) }));
  });
  await page.evaluate((d) => (window as any).markEndedPresent(d), FRI);
  await expect(page.locator('.toast-line2')).toHaveText('Already in your ERP figures');
  await expectTally(page, 'Discrete Mathematics', '18 of 24 attended');
  await expectTally(page, 'Computer Networks', '7 of 10 attended');
});
