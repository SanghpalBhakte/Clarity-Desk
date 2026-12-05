import { test, expect, type Page } from '@playwright/test';

// One attendance maths on every phone (#558). A phone still on the old
// (v1) maths, which added marks made before an ERP scan on top of it, gets
// the ERP-exact numbers, sees what changed once, and never again.
// Friday 16 Oct 2026, 3 pm. Data Structures is on Mondays at 10 am.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const J = (v: unknown) => JSON.stringify(v);
const MONDAYS = ['2026-09-07', '2026-09-14', '2026-09-21', '2026-09-28', '2026-10-05', '2026-10-12'];
// 4 Present then 2 Absent, all before the scan; the scan (saved 14 Oct) says 20 of 28.
const MARKS = Object.fromEntries(MONDAYS.map((d, i) => [d, { DS_1000: i < 4 ? 'attended' : 'skipped' }]));
const DESK = {
  cos_onboarding_dismissed: 'true',
  cos_onboarding_done: '1',
  cos_notified_history: J({ onb_tt_day: '2026-09-01' }),
  cos_timetable_choice: J('custom'),
  cos_custom_timetable: J({ 0: [], 1: [{ subject: 'Data Structures', code: 'DS', time: '10:00', end: '11:00', type: 'Lecture' }], 2: [], 3: [], 4: [], 5: [], 6: [] }),
  cos_attendance: J(MARKS),
  cos_attendance_baseline: J({ DS: { subjectName: 'Data Structures', subjectCode: 'DS', present: 20, absent: 8, leave: 0, notEntered: 0, totalSessions: 60, updatedAt: '2026-10-14T07:00:00.000Z' } }),
};

async function open(page: Page, extra: Record<string, string>) {
  await page.clock.install({ time: new Date('2026-10-16T15:00:00+05:30') });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...DESK, ...extra });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
}

// Opened directly: after a reload the app comes back on Subjects and
// redraws it, so clicking a row can land on the old copy.
async function dsTally(page: Page) {
  await page.evaluate(() => (window as any).openSubjectHub('Data Structures'));
  return page.locator('.hub-tally:visible');
}

for (const [label, extra] of [
  ['kept the old numbers', { cos_att_v2_state: J({ mode: 'v1', decidedAt: '2026-10-14T00:00:00Z' }) }],
  ['never chose', {}],
] as const) {
  test(`a phone that ${label}: ERP-exact numbers, the change shown once, gone after reload`, async ({ page }) => {
    await open(page, extra);
    const notice = page.locator('#att-v2-preview-backdrop');
    await expect(notice).toBeVisible();
    await expect(notice).toContainText('Attendance now matches your ERP');
    await expect(notice).toContainText('70.59% → 71.43%');   // old 24/34, new 20/28
    await expect(notice.getByRole('button')).toHaveText(['Got it']);
    await notice.getByRole('button', { name: 'Got it' }).click();
    await expect(notice).toHaveCount(0);
    await expect(await dsTally(page)).toHaveText('20 of 28 attended');

    await page.reload();
    await page.waitForFunction(() => typeof (window as any).navigate === 'function');
    await page.waitForTimeout(1500);   // the notice waits 0.9 s before it shows
    await expect(notice).toHaveCount(0);
    await expect(await dsTally(page)).toHaveText('20 of 28 attended');
    expect(JSON.parse(await page.evaluate(() => localStorage.getItem('cos_att_v2_state') || '{}')).mode).toBe('v2');
  });
}

test('Settings no longer offers a switch back to the old numbers', async ({ page }) => {
  await open(page, { cos_att_v2_state: J({ mode: 'v2', decidedAt: '2026-10-14T00:00:00Z' }) });
  await page.evaluate(() => (window as any).navigate('settings'));
  await expect(page.locator('#s-att-v2')).toHaveCount(0);
  await expect(page.getByText('Calculate exactly like the college ERP')).toHaveCount(0);
});
