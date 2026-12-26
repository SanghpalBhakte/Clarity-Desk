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
  // Side by side for an hour, each is too narrow for two full-size buttons: the class opens its sheet.
  const block = (name: string) => page.locator('#page-timetable .tt-blk', { hasText: name });
  await block('Geology').locator('.tt-face').click();
  await page.locator('#c2-sheet').getByRole('button', { name: 'Present', exact: true }).click();
  await reload(page);
  await expect(block('Geology').locator('em')).toHaveText('Present');
  await expect(block('Ecology').locator('em')).toHaveCount(0);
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
  await page.evaluate(() => (window as any).openSettingsSection('data'));
  const download = page.waitForEvent('download');
  await page.locator('#st-data').getByRole('button', { name: /^Back up/ }).click();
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
  await page.locator('#tt-preview-backdrop').getByRole('button', { name: 'Add to my desk' }).click();
  await page.locator('#app-confirm-backdrop').getByRole('button', { name: 'Replace timetable' }).click();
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

// Pre-rollout review (11 Dec 2026): saving a scan over a timetable replaced
// a Monday slot and dropped a Friday lab with no warning. Now a replacement
// shows what changes, with Cancel; a first-ever save does not ask.
test.describe('replacing a saved timetable', () => {
  const FRI_NOW = '2026-12-11T12:30:00+05:30';
  const OLD = {
    0: [], 2: [], 3: [], 4: [], 6: [],
    1: [{ subject: 'Computer Networks', code: 'CN201', time: '10:15', end: '11:15', type: 'lecture', room: 'A-204', cid: 'mon1' }],
    5: [
      { subject: 'Computer Networks', code: 'CN201', time: '09:30', end: '10:30', type: 'lecture', room: 'A-204', cid: 'fri1' },
      { subject: 'Computer Networks Lab', code: 'CN201', time: '11:00', end: '12:00', type: 'lab', room: 'Lab 2', cid: 'fri2' },
    ],
  };
  const MARKS = { '2026-12-11': { CN201_0930ifri1: 'attended' } };
  const NEW_SCAN = [
    { day: 'Mon', time: '10:30', end: '11:30', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture' },
    { day: 'Fri', time: '09:30', end: '10:30', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture' },
  ];
  const stored = (page: Page) => page.evaluate(() => ({ tt: localStorage.getItem('cos_custom_timetable'), att: localStorage.getItem('cos_attendance') }));

  async function openFri(page: Page, tt: object, marks: object) {
    await page.clock.install({ time: new Date(FRI_NOW) });
    await page.addInitScript((d) => {
      if (sessionStorage.getItem('__seeded')) return;
      sessionStorage.setItem('__seeded', '1');
      for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
    }, { ...MESSY_FLAGS, cos_push_device: JSON.stringify({ prompted: true }), cos_custom_timetable: JSON.stringify(tt), cos_attendance: JSON.stringify(marks) });
    await page.goto('/');
    await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
    await page.evaluate((s) => (window as any).showTimetablePreviewModal(s), NEW_SCAN);
  }

  test('the confirm lists the changed Monday slot and the removed Friday lab; Cancel changes nothing; Replace keeps the unchanged lecture and its mark', async ({ page }) => {
    await openFri(page, OLD, MARKS);
    const before = await stored(page);
    const review = page.locator('#tt-preview-backdrop');
    await review.getByRole('button', { name: 'Add to my desk' }).click();
    const ask = page.locator('#app-confirm-backdrop');
    await expect(ask).toContainText('Replace your saved timetable?');
    await expect(ask).toContainText('Changed (1):');
    await expect(ask).toContainText('Mon Computer Networks, 10:15 AM to 11:15 AM, A-204 → 10:30 AM to 11:30 AM, A-204');
    await expect(ask).toContainText('Removed (1):');
    await expect(ask).toContainText('Fri 11:00 AM to 12:00 PM: Computer Networks Lab');
    await expect(ask).not.toContainText('Added');
    await expect(ask).not.toContainText('Fri 9:30 AM');   // unchanged: not listed
    await expect(ask).toContainText('A class at a new time starts unmarked; its past marks stay in your history.');

    await ask.getByRole('button', { name: 'Cancel' }).click();
    await expect(ask).toHaveCount(0);
    await expect(review).toBeVisible();                     // the review stays open to fix or save
    expect(await stored(page)).toEqual(before);             // timetable and marks untouched

    await review.getByRole('button', { name: 'Add to my desk' }).click();
    await ask.getByRole('button', { name: 'Replace timetable' }).click();
    await expect(review).toBeHidden();
    const tt = JSON.parse((await stored(page)).tt!);
    expect(tt[1].map((c: any) => `${c.time} ${c.subject}`)).toEqual(['10:30 Computer Networks']);
    expect(tt[5].map((c: any) => `${c.time} ${c.subject} ${c.cid}`)).toEqual(['09:30 Computer Networks fri1']);
    expect(JSON.parse((await stored(page)).att!)['2026-12-11'].CN201_0930ifri1).toBe('attended');
  });

  test('a first-ever save does not ask', async ({ page }) => {
    await openFri(page, { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }, {});
    await page.locator('#tt-preview-backdrop').getByRole('button', { name: 'Add to my desk' }).click();
    await expect(page.locator('#tt-preview-backdrop')).toBeHidden();
    await expect(page.locator('#app-confirm-backdrop')).toHaveCount(0);
    expect(JSON.parse((await stored(page)).tt!)[5]).toHaveLength(1);
  });
});
