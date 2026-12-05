import { test, expect, type Page } from '@playwright/test';
import { MESSY_FLAGS } from './messy-desk.mjs';

// Each class has its own id (#537): a Replace starts unmarked, Edit keeps the
// mark, and old marks (classes saved before ids) show exactly as before.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const NOW = '2026-12-09T12:00:00+05:30';   // a Wednesday, after the 10 AM classes
const WED = 3;
const TODAY = '2026-12-09';

async function open(page: Page, extra: Record<string, string> = {}) {
  await page.clock.install({ time: new Date(NOW) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  // cos_push_device: the class-reminder offer after the first class is not part of these tests.
  }, { ...MESSY_FLAGS, cos_push_device: JSON.stringify({ prompted: true }), cos_custom_timetable: JSON.stringify({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }), ...extra });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetableEntryModal === 'function');
}

async function addClass(page: Page, subject: string, code = '') {
  await page.evaluate((d) => (window as any).showTimetableEntryModal(d, null), WED);
  const modal = page.locator('#tt-entry-modal-backdrop');
  await modal.locator('#tte-subject').fill(subject);
  await modal.locator('#tte-code').fill(code);
  await modal.locator('#tte-time').fill('10:00');
  await modal.locator('#tte-end').fill('11:00');
  await modal.getByRole('button', { name: 'Save Class' }).click();
  await expect(modal).toBeHidden();
}

const wedClasses = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable') || '{}')[3] || []);

async function deleteClass(page: Page, subject: string) {
  const idx = (await wedClasses(page)).findIndex((c: any) => c.subject === subject);
  await page.evaluate(([d, i]) => (window as any).deleteTimetableEntry(d, i), [WED, idx]);
  await page.locator('#app-confirm-backdrop').getByRole('button', { name: 'Delete' }).click();
}

const present = (page: Page, subject: string) => page.getByRole('button', { name: `Present, mark ${subject} as attended` });

async function timetable(page: Page) {
  await page.evaluate(() => (window as any).navigate('timetable'));
}

async function reload(page: Page) {
  await page.reload();
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await timetable(page);
}

for (const [label, code, from, to] of [['with a code', 'QA101', 'Optics', 'Economics'], ['with no code', '', 'Geology', 'Ecology']]) {
  test(`Replace ${label}: ${from} marked Present, deleted, ${to} added in the same slot starts unmarked after reload`, async ({ page }) => {
    await open(page);
    await addClass(page, from, code);
    await timetable(page);
    await present(page, from).click();
    await expect(present(page, from)).toHaveAttribute('aria-pressed', 'true');

    await deleteClass(page, from);
    await addClass(page, to, code);
    await reload(page);
    await expect(present(page, to)).toHaveAttribute('aria-pressed', 'false');
    // The old mark is still stored (history is never rewritten).
    const day = await page.evaluate((t) => JSON.parse(localStorage.getItem('cos_attendance') || '{}')[t] || {}, TODAY);
    expect(Object.values(day)).toEqual(['attended']);
  });
}

test('Edit class: renaming keeps its id and its mark', async ({ page }) => {
  await open(page);
  await addClass(page, 'Optics', 'QA101');
  await timetable(page);
  await present(page, 'Optics').click();
  const [before] = await wedClasses(page);

  await page.evaluate((d) => (window as any).showTimetableEntryModal(d, 0), WED);
  const modal = page.locator('#tt-entry-modal-backdrop');
  await modal.locator('#tte-subject').fill('Optics and Lasers');
  await modal.getByRole('button', { name: 'Save Class' }).click();
  await reload(page);
  const [after] = await wedClasses(page);
  expect(after.cid).toBeTruthy();
  expect(after.cid).toBe(before.cid);
  await expect(present(page, 'Optics and Lasers')).toHaveAttribute('aria-pressed', 'true');
});

test('two codeless classes at the same time keep separate marks', async ({ page }) => {
  await open(page);
  await addClass(page, 'Geology');
  await addClass(page, 'Ecology');
  await timetable(page);
  await present(page, 'Geology').click();
  await reload(page);
  await expect(present(page, 'Geology')).toHaveAttribute('aria-pressed', 'true');
  await expect(present(page, 'Ecology')).toHaveAttribute('aria-pressed', 'false');
});

test('a desk with old marks (classes saved before ids) shows the same marks', async ({ page }) => {
  await open(page, {
    cos_custom_timetable: JSON.stringify({ 0: [], 1: [], 2: [], 3: [
      { time: '10:00', end: '11:00', subject: 'Optics', code: 'QA101', room: '—', teacher: '—', type: 'lecture' },
      { time: '11:00', end: '12:00', subject: 'Geology', code: '', room: '', teacher: '', type: 'lecture' }
    ], 4: [], 5: [], 6: [] }),
    cos_attendance: JSON.stringify({ [TODAY]: { QA101_1000: 'attended', Geology_1100: 'skipped' } })
  });
  await timetable(page);
  await expect(present(page, 'Optics')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('button', { name: 'Absent, mark Geology as skipped' })).toHaveAttribute('aria-pressed', 'true');
  expect((await wedClasses(page)).some((c: any) => c.cid)).toBe(false);   // nothing rewritten
});

test('ids and their marks survive Backup → restore', async ({ page }) => {
  await open(page);
  await addClass(page, 'Optics', 'QA101');
  await timetable(page);
  await present(page, 'Optics').click();
  const [cls] = await wedClasses(page);

  await page.evaluate(() => (window as any).navigate('settings'));
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export Desk Backup/ }).click();
  const file = await (await download).path();

  await page.evaluate(() => { localStorage.removeItem('cos_custom_timetable'); localStorage.removeItem('cos_attendance'); });
  await page.setInputFiles('#import-file-input', file!);
  await page.waitForFunction(() => !!localStorage.getItem('cos_custom_timetable') && !!localStorage.getItem('cos_attendance'));
  expect((await wedClasses(page))[0].cid).toBe(cls.cid);
  await reload(page);
  await expect(present(page, 'Optics')).toHaveAttribute('aria-pressed', 'true');
});

test('scan save: an unchanged class keeps its id and mark; a changed one is new', async ({ page }) => {
  await open(page);
  await addClass(page, 'Optics', 'QA101');
  await timetable(page);
  await present(page, 'Optics').click();
  const [optics] = await wedClasses(page);

  await page.evaluate((s) => (window as any).showTimetablePreviewModal(s), [
    { day: 'Wed', time: '10:00', end: '11:00', subject: 'Optics', code: 'QA101', type: 'lecture' },
    { day: 'Wed', time: '11:00', end: '12:00', subject: 'Economics', code: 'QA102', type: 'lecture' }
  ]);
  await page.locator('#tt-preview-backdrop').getByRole('button', { name: /Confirm & Save Schedule/ }).click();
  await expect(page.locator('#tt-preview-backdrop')).toBeHidden();

  const after = await wedClasses(page);
  expect(after.find((c: any) => c.subject === 'Optics').cid).toBe(optics.cid);
  const econ = after.find((c: any) => c.subject === 'Economics');
  expect(econ.cid).toBeTruthy();
  expect(econ.cid).not.toBe(optics.cid);
  await reload(page);
  await expect(present(page, 'Optics')).toHaveAttribute('aria-pressed', 'true');
  await expect(present(page, 'Economics')).toHaveAttribute('aria-pressed', 'false');
});
