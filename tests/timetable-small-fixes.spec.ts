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

test('Scan review and save message count 4 classes, not 6', async ({ page }) => {
  await open(page);
  await page.evaluate((s) => (window as any).showTimetablePreviewModal(s), FIXTURE);
  const preview = page.locator('#tt-preview-backdrop');
  await expect(preview.getByRole('button', { name: 'See all 4 classes' })).toBeVisible();
  await expect(preview).not.toContainText('6 classes');

  await preview.getByRole('button', { name: 'Add to my desk' }).click();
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
  await preview.locator('.ttp-wk-b').first().click();
  const end = preview.locator('#preview-end-0');
  await end.fill('8:00 AM');
  await end.dispatchEvent('change');
  // The same words from "Done" on that class and from saving the week.
  await preview.getByRole('button', { name: 'Done' }).click();
  await expect(preview.getByText(/the end time must be after the start time/)).toBeVisible();
  await preview.getByRole('button', { name: 'Go back' }).click();
  await preview.getByRole('button', { name: 'Add to my desk' }).click();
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
// A class opens its sheet; the sheet leads to the subject.
async function openSubject(page: Page) {
  await page.locator('#page-timetable .tt-face').first().click();
  await page.locator('#c2-sheet').getByRole('button', { name: 'Open in Subjects' }).click();
}
const shownDay = (page: Page) => page.locator('#page-timetable .tt-tab.active .tt-tab-d');

test('Timetable opens on today again after another day was picked; Back and the Calendar keep their day', async ({ page }) => {
  await openWeek(page);
  await nav(page, 'timetable');
  await expect(shownDay(page)).toHaveText('Thu');
  await page.locator('#page-timetable .tt-tab', { hasText: 'Fri' }).click();
  await expect(shownDay(page)).toHaveText('Fri');

  // Into a subject and back with the phone's Back button: still Friday.
  await openSubject(page);
  await expect(page.locator('#page-subjects')).toBeVisible();
  await page.goBack();
  await expect(shownDay(page)).toHaveText('Fri');

  // The app's own Back keeps it too.
  await openSubject(page);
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
  await expect(page.locator('#page-timetable .tt-blk').first().locator('.tt-due')).toHaveCount(1);
  expect((await lines.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  // The name line and the task line never overlap, and the task is readable on the class that is on now.
  const clear = () => page.locator('#page-timetable .has-due').first().evaluate((e) => {
    const box = (n: Element) => { const r = document.createRange(); r.selectNodeContents(n); return r.getBoundingClientRect(); };
    return { gap: box(e.querySelector('.tt-due-t')!).top - box(e.querySelector('.tt-nm b')!).bottom, top: box(e.querySelector('.tt-nm b')!).top - e.getBoundingClientRect().top,
      same: getComputedStyle(e.querySelector('.tt-due-t')!).color === getComputedStyle(e.querySelector('.tt-nm b')!).color };
  });
  const seen = await clear();
  expect(seen.gap).toBeGreaterThanOrEqual(-3);   // line boxes touch, letters do not
  expect(seen.top).toBeGreaterThanOrEqual(4);
  await page.clock.setSystemTime(new Date('2026-09-24T09:20:00+05:30'));
  await page.evaluate(() => (window as any).setTTDay(4));
  await expect(page.locator('#page-timetable .has-due.is-live')).toHaveCount(1);
  expect((await clear()).same, 'task text takes the live class\'s own text colour').toBe(true);
  await page.locator('#page-timetable .tt-tab', { hasText: 'Fri' }).click();
  await expect(lines).toHaveText(/Cell diagram\s*due/);
  await lines.click();
  await expect(page.locator('#ac-t3')).toBeVisible();
});

test('Timetable marks: nothing looks chosen before it is marked; a mark made on Today shows as one filled answer', async ({ page }) => {
  await openWeek(page);
  await nav(page, 'timetable');
  const look = (name: string) => page.locator(`#page-timetable .tt-att .tt-mk[aria-label^="${name}"]`).nth(1)
    .evaluate((e) => { const s = getComputedStyle(e); return { bg: s.backgroundColor, border: s.borderTopColor, color: s.color }; });
  const clear = 'rgba(0, 0, 0, 0)';
  const present = await look('Present');
  expect(await look('Absent'), 'both answers look the same').toEqual(present);

  // Biology (11:00 to 12:00) has ended: mark it on Today.
  await page.evaluate(() => { const w = window as any; w.navigate('dashboard'); w.setAttendance('2026-09-24', 'BIO_1100', 'attended'); });
  await nav(page, 'timetable');
  await expect(page.locator('#page-timetable .tt-att .tt-mk[aria-label^="Present"]').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(async () => (await look('Present')).bg).not.toBe(clear);
  await expect.poll(async () => (await look('Absent')).bg).toBe(clear);
});

const HOUR = [cls('Data Structures', 'DS', '09:00', '10:00'), cls('Recess', '', '10:00', '10:15', 'off'), cls('Biology', 'BIO', '10:15', '11:15'),
  cls('DBMS Lab', 'DBL', '13:00', '15:00', 'lab'), cls('OOP Lab', 'OOPL', '13:00', '15:00', 'lab'), cls('Physics', 'PHY', '15:00', '16:00')];
async function openHours(page: Page, at: string) {
  await openWeek(page);
  await page.clock.setSystemTime(new Date(`2026-09-24T${at}:00+05:30`));
  await page.evaluate((d) => { localStorage.setItem('cos_custom_timetable', JSON.stringify({ 0: [], 1: d, 2: d, 3: d, 4: d, 5: d, 6: [] })); }, HOUR);
  await nav(page, 'timetable');
}
const blk = (page: Page, name: string) => page.locator('#page-timetable .tt-blk', { hasText: name });

test('The day is drawn to time: a two-hour lab is twice as tall, two at once share the width, and times show only where something starts or stops', async ({ page }) => {
  await openHours(page, '10:35');
  // Measured in one go: the page is still fading up, so separate reads differ by a pixel.
  const [bio, dbms, oop, phy] = await page.locator('#page-timetable').evaluate((p) => ['Biology', 'DBMS Lab', 'OOP Lab', 'Physics'].map((n) => {
    const r = [...p.querySelectorAll('.tt-blk')].find((b) => b.textContent!.includes(n))!.getBoundingClientRect();
    return { x: r.x, y: r.y, width: r.width, height: r.height };
  }));
  expect(Math.abs((dbms.height + 4) - 2 * (bio.height + 4))).toBeLessThanOrEqual(2);
  expect(dbms.y).toBe(oop.y);
  expect(oop.x).toBeGreaterThanOrEqual(dbms.x + dbms.width);
  expect(phy.width).toBeGreaterThan(dbms.width * 1.9);
  await expect(page.locator('.tt-time')).toHaveText(['9:00 AM', '10:15 AM', '1:00 PM', '3:00 PM', '4:00 PM', '10:00 AM', '11:15 AM']);
  await expect(page.locator('.tt-gap')).toHaveText('1h 45m free');
  await expect(page.locator('#page-timetable .tt-tab').first().locator('.tt-mini i')).toHaveCount(5);
  await expect(page.locator('#page-timetable .tt-tab').last().locator('.tt-mini i')).toHaveCount(0);
});

test('The minute tick moves "now" without redrawing, and redraws when the class ends', async ({ page }) => {
  await openHours(page, '10:35');
  const day = page.locator('#page-timetable .tt-day');
  await expect(blk(page, 'Biology')).toHaveAttribute('aria-current', 'time');
  await expect(blk(page, 'Biology')).toContainText('40 min left');
  const at = () => day.evaluate((e) => parseFloat((e as HTMLElement).style.getPropertyValue('--now')));
  const before = await at();
  await day.evaluate((e) => { (e as any).kept = true; });
  await page.clock.runFor(10 * 60_000);
  await expect(blk(page, 'Biology')).toContainText('30 min left');
  expect(await at()).toBeGreaterThan(before);
  expect(await day.evaluate((e) => (e as any).kept)).toBe(true);
  await page.clock.runFor(31 * 60_000);
  await expect(page.locator('.tt-gap')).toHaveText('Free until 1:00 PM');
  await expect(page.locator('#page-timetable [aria-current="time"]')).toHaveCount(0);
});

test('A class still to come opens its sheet on the Timetable: mark it for that day, or edit it', async ({ page }) => {
  await openHours(page, '10:35');
  await page.locator('#page-timetable .tt-tab', { hasText: 'Fri' }).click();
  await expect(page.locator('#page-timetable .tt-att')).toHaveCount(0);
  await blk(page, 'Physics').locator('.tt-face').click();
  const sheet = page.locator('#c2-sheet');
  await expect(sheet).toContainText('Can I skip this?');
  await page.keyboard.press('Escape');
  await expect(blk(page, 'Physics').locator('.tt-face')).toBeFocused();
  await page.keyboard.press('Enter');
  await sheet.getByRole('button', { name: 'Absent', exact: true }).click();
  await expect(blk(page, 'Physics').locator('.is-skipped')).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('cos_attendance')!)))).toEqual(['2026-09-25']);
  await blk(page, 'Physics').locator('.tt-face').click();
  await sheet.getByRole('button', { name: 'Edit class' }).click();
  await expect(page.locator('#tt-entry-modal-backdrop #tte-subject')).toHaveValue('Physics');
});

test('Two older classes with one code and start time each open, edit and get focus back as themselves', async ({ page }) => {
  await openHours(page, '10:35');
  // No cid: both are saved under the same attendance key, code@time.
  await page.evaluate(() => {
    const pair = [{ subject: 'Physics', code: 'PH', time: '15:00', end: '16:00', room: 'A-1', type: 'lecture' }, { subject: 'Physics', code: 'PH', time: '15:00', end: '16:00', room: 'B-2', type: 'lecture' }];
    localStorage.setItem('cos_custom_timetable', JSON.stringify({ 0: [], 1: pair, 2: pair, 3: pair, 4: pair, 5: pair, 6: [] }));
    (window as any).setTTDay(5);
  });
  const faces = page.locator('#page-timetable .tt-face'), sheet = page.locator('#c2-sheet');
  await expect(faces).toHaveCount(2);
  expect(await faces.evaluateAll((f) => new Set(f.map((b) => (b as HTMLElement).dataset.key)).size), 'the two share one key').toBe(1);
  for (const [i, room] of ['A-1', 'B-2'].entries()) {
    await faces.nth(i).click();
    await expect(sheet.locator('.c2-sheet-m').first()).toContainText(room);
    await page.keyboard.press('Escape');
    await expect(faces.nth(i)).toBeFocused();
  }
  await faces.nth(1).click();
  await sheet.getByRole('button', { name: 'Edit class' }).click();
  await expect(page.locator('#tt-entry-modal-backdrop #tte-room')).toHaveValue('B-2');
});

test("Today's add box grows with a long task, keeps it through a redraw and adds it", async ({ page }) => {
  await openHours(page, '10:35');
  await nav(page, 'dashboard');
  const add = page.locator('#quick-add-input:visible');
  const one = (await add.boundingBox())!.height;
  const text = 'DBMS mini project report with ER diagram, normalised tables and viva questions due Friday';
  await add.fill(text);
  await expect.poll(async () => (await add.boundingBox())!.height).toBeGreaterThan(one + 20);
  await page.waitForTimeout(100);
  await page.evaluate(() => (window as any).navigate('dashboard'));
  await expect(add).toHaveValue(text);
  expect((await add.boundingBox())!.height).toBeGreaterThan(one + 20);
  await add.press('Enter');
  await expect(add).toHaveValue('');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks')!)[0].dueDate)).toBe('2026-09-25');
});
