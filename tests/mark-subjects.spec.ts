import { test, expect, type Page } from '@playwright/test';
import { MESSY_FLAGS } from './messy-desk.mjs';

// Marks remember their subject (#542): after a Replace the old subject keeps
// its dated history and the new one starts at nothing, the same on Subjects,
// the Subject Hub and the Weekly Review, in both attendance maths.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const NOW = '2026-12-09T12:00:00+05:30';   // a Wednesday, after the 10 AM class
const WED = 3;
const TODAY = '2026-12-09';
const EMPTY_TT = JSON.stringify({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] });

async function open(page: Page, extra: Record<string, string> = {}) {
  await page.clock.install({ time: new Date(NOW) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  // cos_push_device: the class-reminder offer after the first class is not part of these tests.
  }, { ...MESSY_FLAGS, cos_push_device: JSON.stringify({ prompted: true }), cos_custom_timetable: EMPTY_TT, ...extra });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetableEntryModal === 'function');
}

async function addClass(page: Page, subject: string, code: string) {
  await page.evaluate((d) => (window as any).showTimetableEntryModal(d, null), WED);
  const modal = page.locator('#tt-entry-modal-backdrop');
  await modal.locator('#tte-subject').fill(subject);
  await modal.locator('#tte-code').fill(code);
  await modal.locator('#tte-time').fill('10:00');
  await modal.locator('#tte-end').fill('11:00');
  await modal.getByRole('button', { name: 'Save Class' }).click();
  await expect(modal).toBeHidden();
}

async function replaceOpticsWithEconomics(page: Page) {
  await page.evaluate(() => (window as any).deleteTimetableEntry(3, 0));
  await page.locator('#app-confirm-backdrop').getByRole('button', { name: 'Delete' }).click();
  await addClass(page, 'Economics', 'QA101');
}

const present = (page: Page, subject: string) => page.getByRole('button', { name: `Present, mark ${subject} as attended` });

async function go(page: Page, where: string) {
  await page.evaluate((w) => (window as any).navigate(w), where);
}

async function hub(page: Page, subject: string) {
  await go(page, 'timetable');
  await page.evaluate((s) => (window as any).openSubjectHub(s), subject);
  return page.locator('#page-subjects');
}

async function reload(page: Page) {
  await page.reload();
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
}

for (const maths of ['v2', 'v1']) {
  test(`${maths === 'v1' ? 'phone that kept the old numbers (#558)' : 'v2 maths'}: Optics marked Present, then replaced by Economics: Optics keeps the class, Economics has none, overall counts it once`, async ({ page }) => {
    await open(page, maths === 'v1' ? { cos_att_v2_state: JSON.stringify({ mode: 'v1', decidedAt: '2026-09-01T00:00:00Z' }) } : {});
    await addClass(page, 'Optics', 'QA101');
    await go(page, 'timetable');
    await present(page, 'Optics').click();
    await replaceOpticsWithEconomics(page);
    await reload(page);

    const optics = await hub(page, 'Optics');
    await expect(optics).toContainText('1 of 1 attended');
    const econ = await hub(page, 'Economics');
    await expect(econ).toContainText('No Economics classes marked yet');

    await page.evaluate(() => (window as any).closeSubjectHub());
    await go(page, 'subjects');
    const list = page.locator('#page-subjects');
    // Optics keeps a standing from its one class; Economics has none yet.
    await expect(list).toContainText(/Optics\s*Safe/);
    await expect(list).toContainText(/Economics\s*Not marked yet/);

    await go(page, 'review');
    await expect(page.locator('#page-review')).toContainText('1 marked');
  });
}

test('Undo of a mark still works and leaves the subject with no marks', async ({ page }) => {
  await open(page);
  await addClass(page, 'Optics', 'QA101');
  await go(page, 'timetable');
  await present(page, 'Optics').click();
  await page.getByRole('button', { name: 'Undo' }).first().click();
  await expect(present(page, 'Optics')).toHaveAttribute('aria-pressed', 'false');
  const optics = await hub(page, 'Optics');
  await expect(optics).toContainText('No Optics classes marked yet');
});

test('old marks with no stored subject give the same totals as before', async ({ page }) => {
  await open(page, {
    cos_custom_timetable: JSON.stringify({ 0: [], 1: [], 2: [], 3: [{ time: '10:00', end: '11:00', subject: 'Optics', code: 'QA101', room: '—', teacher: '—', type: 'lecture' }], 4: [], 5: [], 6: [] }),
    cos_attendance: JSON.stringify({ '2026-12-02': { QA101_1000: 'attended' }, [TODAY]: { QA101_1000: 'skipped' } })
  });
  const optics = await hub(page, 'Optics');
  await expect(optics).toContainText('1 of 2 attended');
  expect(await page.evaluate(() => localStorage.getItem('cos_mark_subjects'))).toBeNull();
});

test('Backup → restore keeps the stored subject', async ({ page }) => {
  await open(page);
  await addClass(page, 'Optics', 'QA101');
  await go(page, 'timetable');
  await present(page, 'Optics').click();
  const stored = await page.evaluate(() => localStorage.getItem('cos_mark_subjects'));
  expect(stored).toContain('"name":"Optics"');

  await go(page, 'settings');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export Desk Backup/ }).click();
  const file = await (await download).path();

  await page.evaluate(() => ['cos_mark_subjects', 'cos_attendance', 'cos_custom_timetable'].forEach((k) => localStorage.removeItem(k)));
  await page.setInputFiles('#import-file-input', file!);
  // With the semester flow on, a backup first lands in Past semesters and the
  // student picks "Restore entire desk" to put it back.
  const replace = page.locator('#app-confirm-backdrop').getByRole('button', { name: 'Restore entire desk' });
  await Promise.race([replace.click().catch(() => {}), page.waitForFunction(() => !!localStorage.getItem('cos_mark_subjects'))]);
  await page.waitForFunction(() => !!localStorage.getItem('cos_mark_subjects'));
  expect(await page.evaluate(() => localStorage.getItem('cos_mark_subjects'))).toBe(stored);
});
