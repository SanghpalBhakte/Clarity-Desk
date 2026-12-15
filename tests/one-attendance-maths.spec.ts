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

// Pre-rollout review (11 Dec 2026): a lecture and its lab share a code
// (CN201). Marking the lab Absent showed the lecture's 100% in the toast
// and the at-risk row. Each mark now speaks for its own scope; the counts
// themselves were already right and must stay so.
test.describe('same-code lecture and lab: the lab speaks for itself', () => {
  const FRI = '2026-12-11';
  const CN_WEEK = {
    0: [], 1: [], 2: [], 3: [], 4: [], 6: [],
    5: [
      { subject: 'Computer Networks', code: 'CN201', time: '09:30', end: '10:30', type: 'Lecture', room: 'A-204' },
      { subject: 'Computer Networks Lab', code: 'CN201', time: '11:00', end: '12:00', type: 'Lab', room: 'Lab-2' },
    ],
  };
  // Lecture baseline 18 present, 6 absent up to the day before.
  const BASE = { CN201: { subjectCode: 'CN201', subjectName: 'Computer Networks', present: 18, absent: 6, leave: 0, notEntered: 0, totalSessions: 0, figuresUpTo: '2026-12-10', updatedAt: '2026-12-10T18:00:00+05:30' } };

  async function openCN(page: Page) {
    await page.clock.install({ time: new Date(`${FRI}T12:30:00+05:30`) });
    await page.addInitScript((d) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
    }, {
      cos_onboarding_dismissed: 'true',
      cos_onboarding_done: '1',
      cos_notified_history: J({ onb_tt_day: '2026-12-01' }),
      cos_att_v2_state: J({ mode: 'v2', decidedAt: '2026-12-01T00:00:00Z' }),
      cos_timetable_choice: J('custom'),
      cos_custom_timetable: J(CN_WEEK),
      cos_attendance_baseline: J(BASE),
    });
    await page.goto('/');
    await page.waitForFunction(() => typeof (window as any).setAttendance === 'function');
  }
  const clearToasts = (page: Page) => page.evaluate(() => {
    const w = window as any;
    if (w.toastState && w.toastState.visible && w.closeToast) w.closeToast(w.toastState.visible, true);
    document.querySelectorAll('#toast-container .toast').forEach((t) => t.remove());
  });
  const KEYS = ['CN201_0930', 'CN201_1100'];
  const mark = (page: Page, which: number, status: string) =>
    page.evaluate(([k, s, d]) => (window as any).setAttendance(d, k, s), [KEYS[which], status, FRI] as const);
  // The numbers the student sees: the subject page's lecture and lab lines, and the overall figure on Today.
  async function figures(page: Page) {
    await page.evaluate(() => (window as any).openSubjectHub('Computer Networks'));
    const hub = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
    await page.evaluate(() => (window as any).navigate('dashboard'));
    const today = (await page.locator('#page-dashboard').innerText()).replace(/\s+/g, ' ');
    return { hub, today };
  }
  // Today: the exact ERP figure in the Attendance panel, the whole number (rounded down) in the quick line.
  async function expectTodayOverall(page: Page, exact: string, whole: string) {
    await expect(page.locator('#page-dashboard .att-stat-figure').first()).toHaveText(new RegExp(`^\\s*${exact.replace('.', '\\.')}%\\s*$`));
    expect(await page.locator('#page-dashboard .c2-att').first().textContent()).toContain(`Overall ${whole}%`);
  }

  test('lecture Present, lab Absent: toast, figures and at-risk row each name their scope', async ({ page }) => {
    await openCN(page);
    await clearToasts(page);
    await mark(page, 0, 'attended');
    await expect(page.locator('#toast-container .toast').last()).toContainText('CN201 · Present · 76%');
    await clearToasts(page);

    await mark(page, 1, 'skipped');
    const toast = page.locator('#toast-container .toast').last();
    await expect(toast).toContainText('CN201 · Absent · Lab 0%');
    await expect(toast).not.toContainText('100%');
    await expect(toast).not.toContainText('76%');

    // Counts stay separate and right: lecture 19/25, lab 0/1, overall 19/26.
    let f = await figures(page);
    expect(f.hub).toContain('CN 76.00%');
    expect(f.hub).toContain('19 of 25 attended');
    expect(f.hub).toContain('Lab 0.00%');
    await expectTodayOverall(page, '73.08', '73');

    // Today's sentence: the calculated number, no defaulter-list promise.
    const sentence = page.locator('#page-dashboard .att-stat-message').first();
    await expect(sentence).toHaveText('Attend the next 2 classes to bring your count to 75%.');
    await expect(page.locator('#page-dashboard')).not.toContainText('defaulter list');

    // Subjects: the at-risk row's number is the lab's, beside "Lab at risk".
    await page.evaluate(() => (window as any).navigate('subjects'));
    const row = page.locator('#page-subjects .sj-row').filter({ hasText: 'Computer Networks' }).first();
    await expect(row.locator('.sj-pct')).toHaveText('0%');
    await expect(row).toContainText('Lab at risk · need 3');

    // Undo from the toast takes the lab mark back; marking again brings it back.
    await page.evaluate(() => (window as any).navigate('dashboard'));
    await toast.getByRole('button', { name: 'Undo' }).click();
    f = await figures(page);
    expect(f.hub).not.toContain('Lab 0.00%');
    await expectTodayOverall(page, '76.00', '76');
    await clearToasts(page);
    await mark(page, 1, 'skipped');
    await expect(page.locator('#toast-container .toast').last()).toContainText('CN201 · Absent · Lab 0%');
    f = await figures(page);
    expect(f.hub).toContain('Lab 0.00%');
    await expectTodayOverall(page, '73.08', '73');
  });
});
