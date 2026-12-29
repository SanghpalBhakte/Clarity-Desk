import { test, expect, Page } from '@playwright/test';
import { oldQuickCheck } from './helpers/quick-check';

// "Skip a day?" (docs/superpowers/specs/2026-12-29-skip-a-day-design.md): Today's line names the next safe day
// and opens the calendar. The maths is in tests/verify_skip_day.mjs; this is what a student sees and taps.

const PHONE = { width: 393, height: 852 }, SMALL = { width: 320, height: 640 }, LAPTOP = { width: 1280, height: 800 };
const TUE = '2026-12-29T10:20:00+05:30', THU = '2026-12-31', FRI = '2027-01-01';
const cls = (subject: string, code: string, room = 'FF-24', type = 'lecture') => (time: string, end: string) => ({ subject, code, time, end, type, batches: [], room });
const m3 = cls('Maths III', 'M3', 'SF-32'), ds = cls('Data Structures', 'DS'), os = cls('Operating Systems', 'OS', 'SF-32'), cn = cls('Computer Networks', 'CN');
const jv = cls('Java Programming', 'JAVA', 'FF-26'), db = cls('Database Lab', 'DBL', 'SF-31', 'lab');
const WEEK = {
  1: [m3('09:00', '10:00'), ds('10:00', '11:00'), cn('11:15', '12:15')], 2: [ds('09:00', '10:00'), os('10:00', '11:00'), m3('11:15', '12:15'), db('14:00', '16:00')],
  3: [cn('09:00', '10:00'), jv('10:00', '11:00'), m3('11:15', '12:15')], 4: [os('09:00', '10:00'), ds('10:00', '11:00'), jv('11:15', '12:15')],
  5: [jv('09:00', '10:00'), cn('10:00', '11:00'), os('11:15', '12:15')], 6: [], 0: [],
};
const have = (subjectName: string, subjectCode: string, present: number, held: number) => ({ [subjectCode]: { subjectName, subjectCode, present, absent: held - present, leave: 0, notEntered: 0 } });
const COUNTS = { ...have('Data Structures', 'DS', 26, 31), ...have('Maths III', 'M3', 22, 29), ...have('Operating Systems', 'OS', 21, 25), ...have('Computer Networks', 'CN', 24, 27), ...have('Java Programming', 'JAVA', 18, 23), ...have('Database Lab', 'DBL', 7, 8) };
const TASK = { id: 't1', subject: 'Data Structures', code: 'DS', title: 'Trees quiz', taskType: 'quiz', dueDate: FRI, description: '', priority: 'medium', status: 'pending', isCustom: true, updatedAt: 1 };

async function open(page: Page, extra: Record<string, unknown> = {}, at = TUE) {
  await page.clock.setFixedTime(new Date(at));
  await page.addInitScript((extra) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, JSON.stringify(v));
  }, { cos_profile: { name: 'Riya' }, cos_custom_timetable: WEEK, cos_attendance_baseline: COUNTS, cos_attendance: { '2026-12-28': { M3_0900: 'cancelled', DS_1000: 'cancelled', CN_1115: 'cancelled' }, '2026-12-29': { DS_0900: 'cancelled' } },
    cos_notified_history: { onb_tt_day: '2026-10-20' }, cos_custom_tasks: [TASK], ...extra });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
}
const line = (page: Page) => page.locator('#page-dashboard .c2-att-btn:visible');
const sheet = (page: Page) => page.locator('#c2-sheet');
const day = (page: Page, d: string) => page.locator(`.sk-d[data-day="${d}"]`);
const calendar = async (page: Page) => { await line(page).click(); await expect(sheet(page).locator('h3')).toHaveText('Skip a day?'); };
const askIt = async (page: Page, q: string) => { await sheet(page).locator('.sk-ask input').fill(q); await sheet(page).locator('.sk-ask button').click(); };
const saved = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => k !== 'cos_usage').sort()));

for (const [name, size, words] of [['phone', PHONE, /^\d+% · Thu is safe to miss/], ['laptop', LAPTOP, /^Thu is safe to miss/]] as const) {
  test(`${name}: Today names the next safe day, and Quick check's buttons are gone`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page);
    await expect(line(page)).toHaveCount(1);
    await expect(line(page)).toHaveText(words);
    await expect(page.locator('#assistant-toggle-btn')).toBeHidden();
    await expect(page.locator('#c2-ask-compact')).toBeHidden();
    await calendar(page);
  });
}

test('the way back: one switch returns the button and the old line', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await oldQuickCheck(page);
  await open(page);
  await expect(page.locator('#page-dashboard .c2-att')).toHaveText(/^Overall \d+% · can miss \d+$/);
  await expect(line(page)).toHaveCount(0);
  await page.click('#assistant-toggle-btn');
  await expect(page.locator('#cd-assistant-panel')).toHaveClass(/open/);
});

test('two days that are fine alone: it names the one class to go to, and saves nothing', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  const before = await saved(page);
  await calendar(page);
  await expect(sheet(page).locator('.sk-say')).toContainText('Thu 31 Dec');
  await expect(day(page, THU)).toHaveText('31OK');
  await day(page, THU).click();
  await expect(sheet(page).locator('.c2-wb-big')).toHaveText('Yes, you can miss it');
  await expect(sheet(page).locator('.sk-say')).toContainText(/Every subject you miss stays at 75% or more\.$/);
  await expect(day(page, FRI)).toHaveText('1JAVA');
  await day(page, FRI).click();
  await expect(sheet(page).locator('.c2-wb-big')).toHaveText('Go to JAVA on Thu');
  const java = sheet(page).locator('.sk-rows li').first();
  await expect(java).toContainText('Go Thu, 11:15 AM, FF-26');
  await expect(java).toContainText('78% → 73%');
  await expect(sheet(page).locator('.sk-rows')).toContainText('Trees quiz');
  await sheet(page).getByText('Clear days').click();
  await expect(sheet(page).locator('.sk-d.gone')).toHaveCount(0);
  await day(page, THU).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
  await expect(line(page)).toBeFocused();
  expect(await saved(page)).toBe(before);
  await calendar(page);
  await expect(sheet(page).locator('.sk-d.gone')).toHaveCount(0);   // opened again: a clean page
});

test('typing: days are crossed off, a question is answered here, the old chat never opens', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await calendar(page);
  const crossed = () => sheet(page).locator('.sk-d.gone').evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.day));
  for (const [q, want] of [
    ['going home thursday and friday', [THU, FRI]], ['can i skip tomorrow', ['2026-12-30']], ['mon to wed', ['2027-01-04', '2027-01-05', '2027-01-06']],
    ['skip friday next week', ['2027-01-08']], ['mon to wed next week off', ['2027-01-04', '2027-01-05', '2027-01-06']], ['off thu and fri next week', ['2027-01-07', '2027-01-08']],
    ['leave on 31 dec', [THU]], ['going home for 3 days', ['2026-12-30', THU, FRI]], ['skip friday this week', [FRI]], ['bunk next week', ['2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07', '2027-01-08']],
  ] as const) {
    await askIt(page, q);
    await expect.poll(crossed, { message: q }).toEqual(want);
  }
  await askIt(page, "what's due this week");
  await expect(sheet(page).locator('.sk-told')).toContainText('Trees quiz');
  await askIt(page, 'can i skip java on friday');
  await expect(sheet(page).locator('.sk-told')).toContainText('Java Programming');
  await askIt(page, 'going home on sunday');
  await expect(sheet(page).locator('.sk-told')).toContainText('No classes then');
  await expect(page.locator('#cd-assistant-panel')).not.toHaveClass(/open/);
});

test('a button in an answer opens its page, not behind the sheet', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await calendar(page);
  await askIt(page, 'can i skip java');
  await sheet(page).locator('.sk-told button', { hasText: 'Open Java' }).click();
  await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
  await expect(page.locator('#page-subjects')).toHaveClass(/active/);
});

test('names and typed words are text, never code', async ({ page }) => {
  const evil = '<img src=x onerror="window.__ran=1">';
  await page.setViewportSize(PHONE);
  await open(page, {
    cos_custom_timetable: { ...WEEK, 3: [cls(evil, 'X1')('10:00', '11:00')] }, cos_attendance_baseline: { ...COUNTS, ...have(evil, 'X1', 10, 20) },
    cos_custom_tasks: [{ ...TASK, title: evil, subject: evil, dueDate: '2026-12-30' }],
  });
  await calendar(page);
  await day(page, '2026-12-30').click();
  await askIt(page, evil);
  await expect(sheet(page).locator('.sk-told')).toBeVisible();
  expect(await sheet(page).locator('img').count()).toBe(0);
  expect(await page.evaluate(() => (window as any).__ran)).toBeUndefined();
});

test.describe('the fallback', () => {
  test.use({ serviceWorkers: 'block' });   // its offline copy would answer instead of the blocked file

  test('if the calendar cannot load, Quick check opens instead', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.route('**/skip-day.js*', (r) => r.abort());
    await open(page);
    await line(page).click();
    await expect(page.locator('#cd-assistant-panel')).toHaveClass(/open/);
    await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
  });

  test('if the calendar breaks while drawing, Quick check opens instead', async ({ page }) => {
    await page.setViewportSize(PHONE);
    await page.route('**/skip-day.js*', async (r) => { const res = await r.fetch(); await r.fulfill({ response: res, body: (await res.text()).replace('data = skipDayData();', 'throw new Error("broken");') }); });
    await open(page);
    await line(page).click();
    await expect(page.locator('#cd-assistant-panel')).toHaveClass(/open/);
    await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
  });
});

test('midnight with the sheet open: the day that passed is no longer crossed off', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page);
  await calendar(page);
  await day(page, '2026-12-29').click();
  await expect(sheet(page).locator('.sk-d.gone')).toHaveCount(1);
  await page.clock.setFixedTime(new Date('2026-12-30T00:01:00+05:30'));
  await day(page, THU).click();
  await expect(sheet(page).locator('.sk-d.gone')).toHaveCount(1);
  await expect(day(page, '2026-12-29')).toHaveCount(0);
});

test('low attendance, no attendance and a break say so plainly', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, { cos_attendance_baseline: { ...COUNTS, ...have('Maths III', 'M3', 18, 27), ...have('Operating Systems', 'OS', 17, 24) }, cos_holiday: { on: true, since: '2027-01-04', until: '2027-01-06' } });
  await calendar(page);
  await expect(sheet(page).locator('.sk-rows')).toContainText(/Back at 75% on \w{3} \d+ Jan if you go to all/);
  await expect(sheet(page).locator('.sk-d', { hasText: 'Break' })).toHaveCount(2);
});

test('a subject that is already low is never called fine, even on a day without it', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await open(page, { cos_attendance_baseline: { ...COUNTS, ...have('Maths III', 'M3', 18, 27) } });
  await calendar(page);
  await day(page, THU).click();   // no Maths on Thursday
  await expect(sheet(page).locator('.c2-wb-big')).toHaveText('Yes, you can miss it');
  await expect(sheet(page).locator('.sk-say')).toContainText('Every subject you miss stays at 75% or more. Maths III is still under 75%.');
});

test('no attendance saved: Today has no line, and Ctrl+/ asks for the counts', async ({ page }) => {
  await page.setViewportSize(LAPTOP);
  await open(page, { cos_attendance_baseline: {}, cos_attendance: {} });
  await expect(line(page)).toHaveCount(0);
  await page.keyboard.press('Control+/');
  await expect(sheet(page).locator('.c2-wb-big')).toHaveText('Add your counts');
  await page.keyboard.press('Control+/');
  await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
});

test('320 px with long names: nothing scrolls sideways and every day is a full-size tap', async ({ page }) => {
  await page.setViewportSize(SMALL);
  const long = cls('Universal Human Values and Professional Ethics', 'UHVPE');
  await open(page, { cos_custom_timetable: { ...WEEK, 3: [long('10:00', '11:00')], 6: [long('10:00', '11:00')] }, cos_attendance_baseline: { ...COUNTS, ...have('Universal Human Values and Professional Ethics', 'UHVPE', 10, 20) } });
  await calendar(page);
  await day(page, '2026-12-30').click();
  expect(await sheet(page).evaluate((s) => s.scrollWidth - s.clientWidth)).toBe(0);
  const sizes = await sheet(page).locator('button.sk-d').evaluateAll((els) => els.map((e) => [e.clientWidth, e.clientHeight]));
  for (const [w, h] of sizes) { expect(w).toBeGreaterThanOrEqual(44); expect(h).toBeGreaterThanOrEqual(44); }
});
