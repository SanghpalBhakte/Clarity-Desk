import { test, expect, type Page } from '@playwright/test';

// Older-looking ERP scans never overwrite silently (#541, master QA
// handoff, 5 Dec 2026). Friday 16 Oct 2026, 3 pm. ERP B (up to 15 Oct) is
// saved, Discrete Mathematics is marked Present today, then another scan
// comes in. Every case checks the stored mark, each subject's tally and
// the overall after a reload.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const J = (v: unknown) => JSON.stringify(v);
const FRI = '2026-10-16';
const FRIDAY = [
  { subject: 'Discrete Mathematics', code: 'CD101', time: '09:00', end: '10:00', type: 'Lecture' },
  { subject: 'Computer Networks Laboratory', code: 'CD102', time: '10:15', end: '12:15', type: 'Lab' },
];
const row = (code: string, present: number, absent: number) => ({
  subject: code === 'CD101' ? 'Discrete Mathematics' : 'Computer Networks Laboratory', code, present, absent, leave: 0, notEntered: 0, totalSessions: 60,
});
const ERP_B = [row('CD101', 20, 7), row('CD102', 8, 4)];   // newer, up to 15 Oct
const ERP_A = [row('CD101', 18, 6), row('CD102', 7, 3)];   // older, up to 8 Oct

async function openDesk(page: Page) {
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
    cos_custom_timetable: J({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: FRIDAY, 6: [] }),
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showAttendanceScanReviewModal === 'function');
}

// Opens the review with these rows and this Figures-up-to day, and taps Save.
async function scan(page: Page, rows: object[], upTo: string) {
  await page.evaluate((r) => (window as any).showAttendanceScanReviewModal(r), rows);
  await page.locator('#ab-review-figures-up-to').fill(upTo);
  await page.getByRole('button', { name: /Save All Baselines/ }).click();
}

// ERP B saved, then Discrete Mathematics marked Present today.
async function savedBAndAMark(page: Page) {
  await openDesk(page);
  await scan(page, ERP_B, '2026-10-15');
  await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
  await page.evaluate((d) => (window as any).setAttendance(d, 'CD101_0900', 'attended'), FRI);
}

const older = (page: Page) => page.locator('#ab-older-scan-backdrop');
const olderRow = (page: Page, name: string) => older(page).locator('li', { hasText: name });

// After a reload: the stored mark, both subjects' tallies, the overall.
async function freshSubjects(page: Page) {
  await page.reload();
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => (window as any).navigate('subjects'));
}

async function expectAfterReload(page: Page, dm: string, cn: string, overall: [number, number]) {
  // A fresh load for each subject page, as figures-up-to.spec does.
  for (const [name, text] of [['Discrete Mathematics', dm], ['Computer Networks', cn]]) {
    await freshSubjects(page);
    await page.locator('#page-subjects').getByText(name, { exact: true }).first().click();
    await expect(page.locator('.hub-tally:visible')).toHaveText(text);
  }
  await freshSubjects(page);
  const marks = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance') || '{}'));
  expect(marks[FRI]?.CD101_0900).toBe('attended');
  // The Subjects line rounds down: 29 / 40 = 72.5% reads "72% overall".
  const pct = Math.floor((overall[0] / overall[1]) * 100);
  await expect(page.locator('#page-subjects')).toContainText(`${pct}% overall`);
}

test('Full older scan (A after B): both subjects shown side by side; Save keeps B', async ({ page }) => {
  await savedBAndAMark(page);
  await scan(page, ERP_A, '2026-10-08');
  await expect(older(page)).toBeVisible();
  await expect(older(page)).toContainText('2 subjects look older than what you saved');
  await expect(olderRow(page, 'Discrete Mathematics').locator('.older-saved')).toHaveText('20 of 27 · up to 15 Oct');
  await expect(olderRow(page, 'Discrete Mathematics').locator('.older-new')).toHaveText('18 of 24 · up to 8 Oct');
  await expect(older(page).locator('.older-use:checked')).toHaveCount(0);
  await older(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
  await expectAfterReload(page, '21 of 28 attended', '8 of 12 attended', [29, 40]);
});

test('One-row crop with smaller numbers: only that subject is asked about, the other is untouched', async ({ page }) => {
  await savedBAndAMark(page);
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance_baseline') || '{}').CD102);
  await scan(page, [row('CD101', 18, 6)], '2026-10-15');
  await expect(older(page).locator('li')).toHaveCount(1);
  await expect(older(page)).toContainText('One subject looks older than what you saved');
  await older(page).getByRole('button', { name: 'Save', exact: true }).click();
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance_baseline') || '{}').CD102);
  expect(after).toEqual(before);
  await expectAfterReload(page, '21 of 28 attended', '8 of 12 attended', [29, 40]);
});

test('Mixed newer and older: the newer row updates, the older one asks and is kept', async ({ page }) => {
  await savedBAndAMark(page);
  await scan(page, [row('CD101', 22, 7), row('CD102', 7, 3)], '2026-10-15');
  await expect(older(page).locator('li')).toHaveCount(1);
  await expect(olderRow(page, 'Computer Networks')).toBeVisible();
  await older(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expectAfterReload(page, '23 of 30 attended', '8 of 12 attended', [31, 42]);
});

test('A real correction: "Use this" saves the lower number for that subject only', async ({ page }) => {
  await savedBAndAMark(page);
  await scan(page, [row('CD101', 18, 6), row('CD102', 7, 3)], '2026-10-15');
  await olderRow(page, 'Computer Networks').getByLabel('Use this').check();
  await older(page).getByRole('button', { name: 'Save', exact: true }).click();
  await expectAfterReload(page, '21 of 28 attended', '7 of 10 attended', [28, 38]);
});

test('Identical replay: no question, nothing changes', async ({ page }) => {
  await savedBAndAMark(page);
  const before = await page.evaluate(() => localStorage.getItem('cos_attendance_baseline'));
  await scan(page, ERP_B, '2026-10-15');
  await expect(older(page)).toHaveCount(0);
  await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
  // Earlier toasts (the first save, the mark) may still be showing first.
  await expect(page.locator('.toast-line1', { hasText: 'Nothing new in this scan' })).toBeVisible({ timeout: 20000 });
  expect(await page.evaluate(() => localStorage.getItem('cos_attendance_baseline'))).toBe(before);
  await expectAfterReload(page, '21 of 28 attended', '8 of 12 attended', [29, 40]);
});

test('"This is a new term — replace all" replaces every subject in the scan after a confirm', async ({ page }) => {
  await savedBAndAMark(page);
  await scan(page, ERP_A, '2026-10-08');
  await older(page).getByRole('button', { name: /This is a new term/ }).click();
  const confirm = page.locator('#app-confirm-backdrop');
  await expect(confirm).toContainText('all 2 subjects');
  await confirm.getByRole('button', { name: 'Replace all' }).click();
  await expect(older(page)).toHaveCount(0);
  await expectAfterReload(page, '19 of 25 attended', '7 of 10 attended', [26, 35]);
});
