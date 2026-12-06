import { test, expect, type Page } from '@playwright/test';

// Portal counts with a course code two subjects share (#580, after #575).
// Optics' class was replaced by Economics with the same code QA101, and
// Optics already has figures saved under QA101. Typing counts for one
// subject must never show, overwrite or clear the other one's.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const J = (v: unknown) => JSON.stringify(v);
const WEEK = {
  0: [], 3: [], 4: [], 5: [], 6: [],
  1: [{ subject: 'Audit Optics', code: 'QA101', time: '09:00', end: '10:00', type: 'Lecture' }],
  2: [{ subject: 'Audit Economics', code: 'QA101', time: '09:00', end: '10:00', type: 'Lecture' }],
};
const OPTICS = { subjectCode: 'QA101', subjectName: 'Audit Optics', present: 9, absent: 3, leave: 0, notEntered: 0, totalSessions: 0, figuresUpTo: '2026-10-10', updatedAt: '2026-10-10T12:00:00Z' };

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
    cos_attendance_baseline: J({ QA101: OPTICS }),
    ...extra,
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showBaselineModal === 'function');
}

const portal = (page: Page, subject: string) => page.evaluate((s) => (window as any).showBaselineModal(s, 'manual'), subject);
const picker = (page: Page) => page.locator('#ab-subject-select');
const baselines = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance_baseline') || '{}'));

async function tally(page: Page, name: string) {
  await page.reload();
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => (window as any).navigate('subjects'));
  await page.locator('#page-subjects').getByText(name, { exact: true }).first().click();
  return page.locator('.hub-tally:visible');
}

test('Economics opens as Economics, empty, and saving it leaves Optics\' figures alone', async ({ page }) => {
  await open(page);
  await portal(page, 'Audit Economics');
  await expect(picker(page).locator('option:checked')).toHaveText(/Audit Economics/);
  await expect(page.locator('#ab-present')).toHaveValue('');
  await page.locator('#ab-present').fill('21');
  await page.locator('#ab-absent').fill('7');
  await page.getByRole('button', { name: /Save Baseline/ }).click();
  await expect(page.locator('#baseline-modal-backdrop')).toHaveCount(0);
  const saved = await baselines(page);
  expect(saved.QA101).toMatchObject({ subjectName: 'Audit Optics', present: 9 });
  expect(saved['Audit Economics']).toMatchObject({ subjectName: 'Audit Economics', present: 21, absent: 7 });
  await expect(await tally(page, 'Audit Optics')).toHaveText('9 of 12 attended');
  await expect(await tally(page, 'Audit Economics')).toHaveText('21 of 28 attended');
});

test('picking each subject shows its own figures', async ({ page }) => {
  await open(page);
  await portal(page, 'Audit Optics');
  await expect(page.locator('#ab-present')).toHaveValue('9');
  await picker(page).selectOption('Audit Economics');
  await expect(page.locator('#ab-present')).toHaveValue('');
  await picker(page).selectOption('Audit Optics');
  await expect(page.locator('#ab-present')).toHaveValue('9');
});

test('the subject page opens Portal counts on that subject, not the first with the code', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as any).navigate('subjects'));
  await page.locator('#page-subjects').getByText('Audit Economics', { exact: true }).first().click();
  await page.getByRole('button', { name: /Counts from portal/ }).filter({ visible: true }).first().click();
  await expect(picker(page).locator('option:checked')).toHaveText(/Audit Economics/);
});

test('clearing Economics never clears Optics', async ({ page }) => {
  await open(page, { cos_attendance_baseline: J({ QA101: OPTICS, 'Audit Economics': { ...OPTICS, subjectName: 'Audit Economics', present: 21, absent: 7 } }) });
  await portal(page, 'Audit Economics');
  await expect(page.locator('#ab-present')).toHaveValue('21');
  await page.locator('#ab-clear-btn').click();
  const saved = await baselines(page);
  expect(Object.keys(saved)).toEqual(['QA101']);
  expect(saved.QA101.subjectName).toBe('Audit Optics');
});

test('a code only one subject has still saves under the code', async ({ page }) => {
  await open(page, {
    cos_custom_timetable: J({ 0: [], 1: WEEK[1], 2: [], 3: [], 4: [], 5: [], 6: [] }),
    cos_attendance_baseline: J({}),
  });
  await portal(page, 'QA101');
  await expect(picker(page).locator('option:checked')).toHaveText(/Audit Optics/);
  await page.locator('#ab-present').fill('9');
  await page.locator('#ab-absent').fill('3');
  await page.getByRole('button', { name: /Save Baseline/ }).click();
  expect(Object.keys(await baselines(page))).toEqual(['QA101']);
});
