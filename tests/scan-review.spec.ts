import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';
import { stubOnlineReader } from './helpers/online-reader';
import { layoutFaults } from './helpers/review-layout';

// "Is this your week?", the timetable photo review
// (docs/superpowers/specs/2026-12-26-photo-review-design.md): which lab group, the
// week as a drawing, then one doubtful class at a time. Everything else (one class,
// all classes, what could not be read) is one tap away, at every width.

test.use({ timezoneId: 'Asia/Kolkata' });

const SCAN = [
  { day: 'Mon', time: '09:00', end: '10:00', subject: 'Probability, Statistics and Queuing Theory', code: 'PSQT', room: '304', teacher: 'Prof. Kulkarni', type: 'lecture' },
  { day: 'Mon', time: '11:15', end: '13:15', subject: 'Data Structures Lab', code: 'DSL', room: 'Lab 2', teacher: 'Prof. Joshi', type: 'lab' },
  { day: 'Mon', time: '14:00', end: '15:00', subject: '', type: 'lecture', isUncertain: true },
  { day: 'Tue', time: '10:00', end: '11:00', subject: 'Database Management Systems', code: 'DBMS', room: '210', teacher: 'Dr. Patil', type: 'lecture' },
];

const PHONE = { width: 390, height: 844 }, LAPTOP = { width: 1366, height: 800 };
const PHOTO = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };
// The app's offline copy of timetable-ocr.js would answer before the stand-in below can.
test.use({ serviceWorkers: 'block' });

const sheet = (page: Page) => page.locator('#tt-preview-backdrop');
const button = (page: Page, name: string | RegExp) => sheet(page).getByRole('button', { name, exact: typeof name === 'string' });
const heading = (page: Page, name: string) => expect(sheet(page).getByRole('heading', { name, exact: true })).toBeVisible();
const savedTimetable = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable') || '{}'));

async function openApp(page: Page, viewport: { width: number; height: number }, desk: Record<string, string> = {}) {
  await page.setViewportSize(viewport);
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS, ...desk });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
}

async function openReview(page: Page, viewport: { width: number; height: number }, rows: unknown[] = SCAN, desk: Record<string, string> = {}) {
  await openApp(page, viewport, desk);
  await page.evaluate((r) => (window as any).showTimetablePreviewModal(r, { fromScan: true }), rows);
  await expect(sheet(page).getByRole('heading').first()).toBeVisible();
  return sheet(page);
}

// A photo picked for real; only the reader's answer is ours.
async function scanWith(page: Page, viewport: { width: number; height: number }, answer: Record<string, unknown>, desk: Record<string, string> = {}) {
  await page.route('**/timetable-ocr.js*', async (route) => {
    const file = await route.fetch();
    const js = (await file.text()).replace('async function extractTimetableFromImage(', 'async function extractTimetableFromImage() { return structuredClone(window.__answer); }\nasync function theRealReader(');
    await route.fulfill({ response: file, body: js });
  });
  await openApp(page, viewport, { cos_photo_reading: 'device', ...desk });
  await page.evaluate((a) => { (window as any).__answer = a; }, answer);
  await pickPhoto(page, () => page.evaluate(() => (window as any).triggerTimetableImport()));
}
async function pickPhoto(page: Page, open: () => Promise<void>) {
  const chooser = page.waitForEvent('filechooser');
  await open();
  await (await chooser).setFiles(PHOTO);
  await page.locator('#scan-photo-anyway-btn').click();   // the 1x1 photo is too small for the photo check
}

// The messy desk already has a timetable, so saving a scan over it asks first (pre-rollout review).
async function save(page: Page) {
  await button(page, 'Add to my desk').click();
  const ask = page.locator('#app-confirm-backdrop');
  await expect(ask).toContainText('Replace your saved timetable?');
  await ask.getByRole('button', { name: 'Replace timetable' }).click();
  await expect(sheet(page)).toHaveCount(0);
}
const type = async (page: Page, id: string, value: string) => {
  await sheet(page).locator(id).fill(value);
  await sheet(page).locator(id).press('Tab');
};
const check = (page: Page) => sheet(page).locator('.ttp-check');
const noChecks = (page: Page) => expect(check(page)).toHaveCount(0);

// ── The week ──────────────────────────────────────────────────
const cls = (day: string, time: string, end: string, subject: string, code = '', extra = {}) => ({ day, time, end, subject, code, type: / Lab$/.test(subject) ? 'lab' : 'lecture', room: 'B-204', teacher: 'Prof. AB', ...extra });
const WEEK = [
  cls('Mon', '10:00', '11:00', 'Artificial Intelligence', 'AI'), cls('Mon', '11:00', '12:00', 'Computer Architecture', 'CA'), cls('Mon', '12:45', '14:45', 'Data Structures Lab', 'DSL', { batches: ['A1'] }),
  cls('Mon', '12:45', '14:45', 'Operating Systems Lab', 'OSL', { batches: ['A2'] }), cls('Mon', '15:00', '18:00', 'MDM', '', { subjectInferred: true }),
  cls('Tue', '10:00', '12:00', 'Operating Systems Lab', 'OSL', { batches: ['A1'] }), cls('Tue', '12:45', '13:45', 'Universal Human Values and Professional Ethics', 'UHV'), cls('Tue', '15:00', '18:00', 'Open Elective 3', 'OE-3', { isUncertain: true }),
  cls('Wed', '10:00', '11:00', 'Database Management Systems', 'DBMS'), cls('Wed', '13:45', '14:45', 'Environmental Studies', 'EVS'),
  cls('Fri', '10:00', '11:00', 'Chemistry'), cls('Fri', '15:00', '16:00', 'Artificial Intelligence', 'AI'), cls('Fri', '17:00', '18:00', '', '', { isUncertain: true }),
  cls('Sat', '10:00', '12:00', 'Ability Enhancement Course', 'AEC'),
];
const A1 = { cos_profile: JSON.stringify({ name: 'Asha', batch: 'A1' }) };

for (const viewport of [{ width: 320, height: 640 }, { width: 360, height: 780 }, { width: 393, height: 852 }, { width: 412, height: 780 }, { width: 640, height: 450 }, { width: 1024, height: 768 }, LAPTOP, { width: 1366, height: 650 }, { width: 1920, height: 1000 }]) {
  test(`At ${viewport.width}x${viewport.height} every screen of the review lines up and nothing is cut`, async ({ page }) => {
    await openReview(page, viewport, WEEK);
    await heading(page, 'Which lab group are you in?');
    expect(await layoutFaults(page), 'lab group').toEqual([]);
    await sheet(page).locator('[data-group="A1"]').click();
    await heading(page, 'Is this your week?');
    expect(await layoutFaults(page), 'week').toEqual([]);
    await button(page, 'Fix it').click();
    expect(await layoutFaults(page), 'one class').toEqual([]);
    await sheet(page).getByText('More details').click();
    expect(await layoutFaults(page), 'one class, all of it').toEqual([]);
    await button(page, 'Done').click();
    await button(page, /^See all/).click();
    expect(await layoutFaults(page), 'all classes').toEqual([]);
  });
}

test('the week shows each day, what needs a check and a day with nothing', async ({ page }) => {
  await openReview(page, PHONE, WEEK, A1);
  await heading(page, 'Is this your week?');
  await expect(sheet(page).locator('.ttp-wk-days span')).toHaveText(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']);
  await expect(sheet(page).locator('.ttp-wk-none')).toHaveCount(1);
  await expect(sheet(page).locator('.ttp-wk-none')).toHaveText(/None\s*found/);
  await expect(button(page, 'Thursday')).toHaveCount(0);
  await expect(sheet(page).locator('.ttp-wk-b.ask')).toHaveCount(3);
  await expect(button(page, 'Monday, 3:00 to 6:00 PM, MDM, needs a check')).toBeVisible();
  await expect(button(page, 'Wednesday, 10:00 to 11:00 AM, Database Management Systems')).toBeVisible();
  await expect(button(page, /Operating Systems Lab/)).toHaveCount(1);   // Tuesday's, not A2's on Monday
  await expect(button(page, 'See all 13 classes')).toBeVisible();
});

test('one check at a time: Yes fills the class in, and the next one follows', async ({ page }) => {
  await openReview(page, PHONE, WEEK, A1);
  const before = await savedTimetable(page);
  await heading(page, 'Is this right?');
  await expect(check(page)).toContainText('1 of 3');
  await expect(check(page)).toContainText('MDM');
  await expect(check(page)).toContainText('Monday, 3:00 to 6:00 PM');
  await expect(check(page)).toContainText('The name is a guess.');
  await expect(sheet(page).locator('.ttp-wk-b.cur')).toHaveText('MDM');
  await button(page, 'Yes').click();
  await expect(check(page)).toContainText('2 of 3');
  await expect(check(page)).toContainText('Open Elective 3');
  await expect(button(page, 'Yes')).toBeFocused();
  await expect(sheet(page).locator('.ttp-wk-b.ask')).toHaveCount(2);
  await button(page, 'Yes').click();
  // A class with no name can't be right as it is.
  await heading(page, 'What is this class?');
  await expect(check(page)).toContainText('3 of 3');
  await expect(button(page, 'Yes')).toHaveCount(0);
  await button(page, 'Add the name').click();
  await type(page, '#preview-subject-12', 'Physics');
  await button(page, 'Done').click();
  await noChecks(page);
  await expect(sheet(page).getByRole('heading', { name: 'Is this your week?' })).toBeFocused();
  expect(await savedTimetable(page)).toEqual(before);   // nothing saved until "Add to my desk"
  await save(page);
  expect((await savedTimetable(page))[5].map((c: any) => c.subject)).toEqual(['Chemistry', 'Artificial Intelligence', 'Physics']);
});

test('two quick taps on Yes answer one class, not two', async ({ page }) => {
  await openReview(page, PHONE, WEEK, A1);
  await button(page, 'Yes').dblclick();
  await expect(check(page)).toContainText('2 of 3');
  await page.waitForTimeout(400);
  await expect(check(page)).toContainText('2 of 3');
});

test('a class in the week opens on a tap, and several at once open the list', async ({ page }) => {
  await openReview(page, PHONE, WEEK);
  await button(page, /^Not sure/).click();
  await expect(button(page, /^Monday, 12:45 to 2:45 PM, 2 classes: Data Structures Lab, Operating Systems Lab$/)).toHaveText(/2 labs/);
  await button(page, /^Monday, 12:45 to 2:45 PM, 2 classes/).click();
  await heading(page, 'Monday');
  await button(page, 'Go back').click();
  await button(page, 'Friday, 10:00 to 11:00 AM, Chemistry').click();
  await expect(sheet(page).locator('#preview-subject-10')).toHaveValue('Chemistry');
  await button(page, 'Go back').click();
  await heading(page, 'Is this your week?');
});

// ── One class ─────────────────────────────────────────────────
for (const viewport of [{ width: 360, height: 780 }, { width: 640, height: 450 }, LAPTOP]) {   // 640 is a laptop at 200% zoom
  test(`At ${viewport.width} px fixing classes and saving keeps what was typed`, async ({ page }) => {
    await openReview(page, viewport);
    await button(page, 'Add the name').click();
    await type(page, '#preview-subject-2', 'Operating Systems');
    await button(page, 'Done').click();
    await noChecks(page);
    await button(page, 'See all 4 classes').click();
    await sheet(page).locator('[data-row="3"]').click();
    await type(page, '#preview-end-3', '11:30 AM');
    await sheet(page).getByText('More details').click();
    await type(page, '#preview-room-3', '212');
    await sheet(page).getByLabel('Day').selectOption('Wed');
    await button(page, 'Done').click();
    await heading(page, 'Wednesday');   // back in the list, under its new day
    await expect(sheet(page).locator('[data-row="1"]')).toHaveText(/^11:15 AM\s*Data Structures Lab$/);   // "Lab" once, not again under the name
    await save(page);
    const tt = await savedTimetable(page);
    expect(tt[1].map((c: any) => [c.time, c.end, c.subject])).toEqual([
      ['09:00', '10:00', expect.stringMatching(/^Probability/)], ['11:15', '13:15', 'Data Structures Lab'], ['14:00', '15:00', 'Operating Systems']]);
    expect(tt[2]).toEqual([]);
    expect(tt[3][0]).toMatchObject({ code: 'DBMS', room: '212', teacher: 'Dr. Patil', time: '10:00', end: '11:30' });
  });
}

test('saving with a problem opens that class at the field to fix', async ({ page }) => {
  const before = JSON.stringify((await openReview(page, PHONE), await savedTimetable(page)));
  await button(page, 'Add to my desk').click();
  await expect(sheet(page).locator('#preview-subject-2')).toBeFocused();
  await expect(sheet(page).getByText('Monday, 2:00 PM: add the subject name.')).toBeVisible();
  await type(page, '#preview-subject-2', 'Operating Systems');
  await type(page, '#preview-end-2', '1:00 PM');
  await button(page, 'Done').click();
  await expect(sheet(page).getByText('Monday, 2:00 PM: the end time must be after the start time.')).toBeVisible();
  await expect(sheet(page).locator('#preview-end-2')).toBeFocused();
  expect(JSON.stringify(await savedTimetable(page))).toBe(before);
  await type(page, '#preview-end-2', '3:00 PM');
  await button(page, 'Done').click();
  await heading(page, 'Is this your week?');
  await save(page);
});

test('Keyboard open (short screen): the field and Done are both in view', async ({ page, browserName }) => {
  // A real iPhone scrolls the tapped field above its keyboard by itself; a script's focus() does not.
  test.skip(browserName === 'webkit', 'needs a real iPhone keyboard');
  await openReview(page, { width: 390, height: 420 });   // about what is left above a phone keyboard
  await button(page, 'Add the name').click();
  const field = sheet(page).locator('#preview-subject-2');
  await field.fill('Operating Systems');
  await expect(field).toBeInViewport();
  await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 });
});

test('a class can be added and removed; one left empty is not kept', async ({ page }) => {
  await openReview(page, PHONE, [SCAN[0], SCAN[3]]);
  await button(page, 'See all 2 classes').click();
  await button(page, 'Add a class').click();
  await button(page, 'Go back').click();
  await expect(sheet(page).locator('.ttp-all .c2-row')).toHaveCount(2);
  await button(page, 'Add a class').click();
  await sheet(page).getByLabel('Subject').fill('Physics');
  await button(page, 'Done').click();
  await expect(sheet(page).locator('.ttp-all .c2-row')).toHaveCount(3);
  await sheet(page).locator('[data-row="1"]').click();   // by place: a narrow screen shows "DBMS"
  await expect(sheet(page).getByLabel('Subject')).toHaveValue('Database Management Systems');
  await button(page, 'Remove it').click();
  await save(page);
  const tt = await savedTimetable(page);
  expect([tt[1].map((c: any) => c.subject).at(-1), tt[2]]).toEqual(['Physics', []]);
});

test('closing one class or the list goes back a screen; closing the week closes the review', async ({ page }) => {
  await openReview(page, PHONE);
  await button(page, 'See all 4 classes').click();
  await button(page, /Data Structures Lab/).click();
  await button(page, 'Go back').click();
  await expect(sheet(page).locator('.ttp-all')).toBeVisible();
  await button(page, 'Go back').click();
  await heading(page, 'Is this your week?');
  await button(page, 'Close').click();
  await expect(sheet(page)).toHaveCount(0);
});

// ── What asks for a check ─────────────────────────────────────
// Pre-rollout review (11 Dec 2026): a scan of the six-row demo timetable (no
// break row on the image) came back with three Recess rows; the Friday one
// sits inside the Friday lecture, yet the review said nothing.
const DEMO_SCAN = [
  { day: 'Mon', time: '09:00', end: '10:00', subject: 'Database Management Systems', code: 'DBMS202', room: 'B-101', type: 'lecture' },
  { day: 'Mon', time: '10:15', end: '11:15', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture' },
  { day: 'Mon', time: '11:30', end: '13:00', subject: 'Computer Networks Lab', code: 'CN201', room: 'Lab 1', type: 'lab', batches: ['B1'] },
  { day: 'Mon', time: '11:30', end: '13:00', subject: 'Computer Networks Lab', code: 'CN201', room: 'Lab 2', type: 'lab', batches: ['B2'] },
  { day: 'Tue', time: '14:00', end: '15:00', subject: 'Probability and Statistics', code: 'PS203', room: 'A-205', type: 'lecture' },
  { day: 'Fri', time: '09:30', end: '10:30', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture' },
  { day: 'Mon', time: '10:00', end: '10:15', subject: 'Recess', code: 'REC', room: '—', teacher: '—', type: 'off' },
  { day: 'Mon', time: '11:15', end: '11:30', subject: 'Recess', code: 'REC', room: '—', teacher: '—', type: 'off' },
  { day: 'Fri', time: '10:00', end: '10:15', subject: 'Recess', code: 'REC', room: '—', teacher: '—', type: 'off' },
];

for (const viewport of [LAPTOP, PHONE]) {
  test(`At ${viewport.width} px a break inside a class is asked about, and saving waits until it is fixed`, async ({ page }) => {
    await openReview(page, viewport, DEMO_SCAN);
    await button(page, /^Not sure/).click();
    // Only the Friday break: Monday's breaks sit between classes, and B1/B2 labs at the same time are fine.
    await heading(page, 'Is there a break here?');
    await expect(check(page)).toContainText('Friday, 10:00 to 10:15 AM');
    await expect(check(page)).toContainText('It’s inside a class.');
    await expect(check(page).getByText(/ of /)).toHaveCount(0);
    await expect(button(page, 'Yes')).toHaveCount(0);
    const before = JSON.stringify(await savedTimetable(page));
    await button(page, 'Add to my desk').click();
    await expect(page.getByText('Friday, 10:00 AM: this Recess is inside a class. Remove it or change its time.')).toBeVisible();
    expect(JSON.stringify(await savedTimetable(page))).toBe(before);   // nothing saved
    await button(page, 'Go back').click();
    await button(page, 'Remove it').click();
    await noChecks(page);
    await save(page);
    const tt = await savedTimetable(page);
    expect(tt[5].map((c: any) => `${c.time} ${c.subject}`)).toEqual(['09:30 Computer Networks']);
    expect(tt[1].filter((c: any) => c.type === 'off').map((c: any) => c.time)).toEqual(['10:00', '11:15']);
    expect(tt[1].filter((c: any) => c.type === 'lab').map((c: any) => c.room).sort()).toEqual(['Lab 1', 'Lab 2']);
  });
}

const mixed = 'Int to Web Prg AI W5067 BS ED WS BKM Int AI ML W504 Lab';
test('names that may be joined are asked about: right as they are, or typed again', async ({ page }) => {
  await openReview(page, { width: 320, height: 820 }, [
    { ...SCAN[0], subject: mixed },
    { ...SCAN[1], subject: 'ED AI WS MAM ED B212A RDM Statistics A1043 Lab', batches: [] },
    { ...SCAN[3], subject: 'Statistics W101' },
  ]);
  const before = await savedTimetable(page);
  await expect(check(page)).toContainText('1 of 2');
  await expect(check(page)).toContainText('This may be two names.');
  await button(page, 'Yes').press('Enter');
  await expect(check(page)).toContainText('2 of 2');
  await button(page, 'Fix it').click();
  await type(page, '#preview-subject-1', 'Statistics');
  await button(page, 'Done').click();
  await noChecks(page);
  expect(await savedTimetable(page)).toEqual(before);
});

test('rooms with a hyphen show joined names before clean-up', async ({ page }) => {
  await openReview(page, PHONE, [{ ...SCAN[0], subject: 'DBMS Lab A-101 then CN Lab B-202' }, { ...SCAN[1], subject: 'DBMS A-101 CN B-202' }]);
  await expect(check(page)).toContainText('1 of 2');
  await expect(check(page)).toContainText('This may be two names.');
});

test('the question follows the class: its new time and day, still asked until the name is settled', async ({ page }) => {
  await openReview(page, PHONE, [{ ...SCAN[0], subject: mixed, end: '15:00' }]);
  await expect(check(page)).toContainText('Monday, 9:00 AM to 3:00 PM');
  await button(page, 'Fix it').click();
  await type(page, '#preview-time-0', '10:30 AM');
  await sheet(page).getByText('More details').click();
  await sheet(page).getByLabel('Day').selectOption('Wed');
  await button(page, 'Done').click();
  await expect(check(page)).toContainText('Wednesday, 10:30 AM to 3:00 PM');
  await expect(check(page)).toContainText('This may be two names.');
});

test('joined names from the on-phone grid reader are asked about; the cell text and the photo place are never saved', async ({ page }) => {
  // Exactly what reconstructTimetable2DGrid returns for that cell: the first room is
  // already in the room field. tests/verify_scan_joined_names.mjs pins this output.
  await openReview(page, PHONE, [{
    day: 'Mon', time: '09:00', end: '10:00', subject: 'DBMS then CN B-202 Lab', code: '', room: 'A-101',
    teacher: '', type: 'lab', batches: [], isUncertain: false, subjectInferred: false,
    scanText: 'DBMS Lab A-101 then CN Lab B-202', photo: { x0: 1, y0: 2, x1: 33, y1: 14 },
  }]);
  await expect(check(page)).toContainText('This may be two names.');
  await button(page, 'Yes').click();
  await save(page);
  const saved = await page.evaluate(() => JSON.stringify(localStorage));
  expect(saved).toContain('DBMS then CN');
  expect(saved).not.toMatch(/scanText|\\"photo\\"/);
});

test('a room list, a repeated room and a long subject alone are not joined names', async ({ page }) => {
  await openReview(page, { width: 360, height: 780 }, [
    SCAN[0], { ...SCAN[1], subject: 'Data Structures B212 W504' }, { ...SCAN[3], subject: 'Networks B212 Lab B212' }]);
  await heading(page, 'Is this your week?');
  await noChecks(page);
});

test('an unreadable scanned time is shown as text, never run, and asks when the class is', async ({ page }) => {
  // An online scan keeps a time it cannot read as-is (sanitizeAiScheduleRows).
  const bad = '9"><img src=x onerror="window.__ran=1">';
  await openReview(page, { width: 360, height: 820 }, [{ ...SCAN[0], time: bad, end: `${bad}x` }, SCAN[3]]);
  await heading(page, 'When is this class?');
  await expect(button(page, 'Yes')).toHaveCount(0);
  await expect(sheet(page).locator('.ttp-wk-none')).toHaveCount(3);   // Monday has a class, so it is not "None found"
  await button(page, 'Add the time').click();
  await expect(sheet(page).locator('#preview-time-0')).toHaveValue(bad);
  await expect(sheet(page).locator('#preview-end-0')).toHaveValue(`${bad}x`);
  await button(page, 'Go back').click();
  await button(page, 'See all 2 classes').click();
  await expect(sheet(page).locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__ran)).toBeUndefined();
});

// Release review (17 Dec 2026): a break the scan itself was unsure of, outside any class, must still ask.
test('a break the scan was unsure of asks for a check, and naming it settles it', async ({ page }) => {
  await openReview(page, PHONE, [...DEMO_SCAN.slice(0, 2), { ...DEMO_SCAN[6], isUncertain: true }]);
  await expect(check(page)).toContainText('Recess');
  await button(page, 'Fix it').click();
  await type(page, '#preview-subject-2', 'Lunch');
  await button(page, 'Done').click();
  await noChecks(page);
  await save(page);
  expect((await savedTimetable(page))[1].filter((c: any) => c.type === 'off').map((c: any) => c.time)).toEqual(['10:00']);
});

test('the same break on three days is the sheet’s own, so it is not asked about; a break on one day still is', async ({ page }) => {
  const recess = (day: string, time: string, end: string) => ({ day, time, end, subject: 'Recess', type: 'off', isUncertain: true });
  await openReview(page, PHONE, [...DEMO_SCAN.slice(0, 2), ...['Mon', 'Tue', 'Wed'].map((d) => recess(d, '14:45', '15:00')), recess('Thu', '13:00', '13:45')]);
  await expect(check(page)).toContainText('Thursday, 1:00 to 1:45 PM');
  await expect(sheet(page).locator('.ttp-q')).not.toContainText(' of ');   // the only one
  await expect(sheet(page).locator('.ttp-wk-b.ask')).toHaveText(['Break']);
  await button(page, 'Yes').click();
  await noChecks(page);
  await button(page, /^See/).click();
  await expect(sheet(page).locator('[data-row="2"]')).toHaveText(/^2:45 PM\s*Recess$/);   // no "Not a class" under a break
});

// Codex review (PR #734): with no class to show, the list was the only way to fix these, and it had no button.
test('a scan with only NCC in it still opens the full list, where NCC can become a class', async ({ page }) => {
  await openReview(page, PHONE, [{ day: 'Sat', time: '09:00', end: '11:00', subject: 'NCC', type: 'lecture' }]);
  await expect(sheet(page)).toContainText('Not counted as a class: NCC. If you get attendance for it, change it in the full list.');
  expect(await layoutFaults(page)).toEqual([]);
  await button(page, 'Open the full list').click();
  await sheet(page).locator('[data-row="0"]').click();
  await sheet(page).getByLabel('Type').selectOption('lecture');
  await button(page, 'Done').click();
  await save(page);
  expect((await savedTimetable(page))[6].map((c: any) => c.subject)).toEqual(['NCC']);
});

// Spec review (PR #661): the break doubt never leaks into class rows.
test('a doubtful class switched to Off and back still asks for a check', async ({ page }) => {
  await openReview(page, LAPTOP, [{ ...SCAN[0], isUncertain: true }, SCAN[3]]);
  await button(page, 'Fix it').click();
  await sheet(page).getByText('More details').click();
  await sheet(page).getByLabel('Type').selectOption('off');
  await sheet(page).getByLabel('Type').selectOption('lecture');
  await button(page, 'Done').click();
  await heading(page, 'Is this right?');
});

// A weak photo read on the phone (2026-12-26): every row asks for a check, breaks
// too. The student can still save what is right.
for (const viewport of [{ width: 360, height: 800 }, LAPTOP]) {
  test(`At ${viewport.width} px a scan with a check on every class says so, and can still be saved`, async ({ page }) => {
    const rows = DEMO_SCAN.slice(0, 7).map((r) => ({ ...r, isUncertain: true }));   // six classes and a break
    await openReview(page, viewport, rows);
    await button(page, /^Not sure/).click();
    await expect(check(page)).toContainText('1 of 7');
    await expect(sheet(page).locator('.ttp-wk-b:not(.ask)')).toHaveCount(0);
    await button(page, 'See all 6 classes').click();
    await expect(sheet(page).getByText('Check', { exact: true })).toHaveCount(7);
    await save(page);
    expect(Object.values(await savedTimetable(page)).flat()).toHaveLength(rows.length);
  });
}

// Two different classes at one time (2026-12-25): a wrong read put two subjects in
// the same hour and the review said nothing. Both ask now; saving still works.
const CLASH_SCAN = [
  { day: 'Mon', time: '10:00', end: '11:00', subject: 'Computer Networks', type: 'lecture' },
  { day: 'Mon', time: '10:00', end: '11:00', subject: 'Probability and Statistics', type: 'lecture' },
  { day: 'Tue', time: '10:00', end: '12:00', subject: 'Computer Networks Lab (B1)', type: 'lab' },
  { day: 'Tue', time: '10:00', end: '12:00', subject: 'Database Management Systems Lab (B2)', type: 'lab' },
];

// A whole scan with Read online: the phone reads nothing, the (faked) online reader answers.
async function scanOnline(page: Page, viewport: { width: number; height: number }, schedule: unknown[]) {
  await stubOnlineReader(page, { schedule });
  await openApp(page, viewport, { cos_photo_reading: 'online' });
  await page.evaluate(() => {
    (window as any).Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: '', words: [] } }) }) };
  });
  await pickPhoto(page, () => page.evaluate(() => (window as any).triggerTimetableImport()));
  await button(page, /^Not sure/).click({ timeout: 20_000 });
}

for (const viewport of [LAPTOP, PHONE]) {
  test(`At ${viewport.width} px two classes at the same time ask until one is moved`, async ({ page }) => {
    await scanOnline(page, viewport, CLASH_SCAN);
    await expect(check(page)).toContainText('1 of 2');   // Monday's pair, not Tuesday's B1 and B2 labs
    await expect(check(page)).toContainText(/Same time as (Computer Networks|Probability and Statistics)\./);
    await button(page, 'Fix it').click();
    await sheet(page).getByText('More details').click();
    await sheet(page).getByLabel('Day').selectOption('Wed');
    await button(page, 'Done').click();
    await noChecks(page);
  });

  test(`At ${viewport.width} px Yes keeps two classes at the same time, until one of them changes`, async ({ page }) => {
    await scanOnline(page, viewport, CLASH_SCAN);
    await button(page, 'Yes').click();
    await noChecks(page);   // one answer for the pair
    await button(page, 'See all 4 classes').click();
    await button(page, /Probability and Statistics/).click();
    await sheet(page).getByLabel('Ends').fill('12:00 PM');
    await button(page, 'Done').click();
    await button(page, 'Go back').click();
    await heading(page, 'Is this right?');
    await save(page);
    const tt = await savedTimetable(page);
    expect(tt[1].map((c: any) => `${c.time} ${c.subject}`).sort()).toEqual(['10:00 Computer Networks', '10:00 Probability and Statistics']);
    expect(tt[2]).toHaveLength(2);
  });
}

// ── Lab groups ────────────────────────────────────────────────
// A printed box with one class per lab group becomes one row per group (the rows
// here are what tests/verify_ruled_cell_split.mjs gets from such a box). G is a
// letter the app's own group list does not have: the scan brings it.
const row = (day: string, time: string, end: string, subject: string, room: string, group = '') => ({
  day, time, end, subject, code: '', room, teacher: 'Prof. AB', isUncertain: false, ...(group ? { type: 'lab', batches: [group] } : { type: 'lecture' }) });
const LAB_GROUPS = ['Mon', 'Tue', 'Wed'].flatMap((d) => [
  row(d, '10:00', '11:00', 'Algebra', 'W105'), row(d, '11:00', '12:00', 'Robotics Lab', 'W101', 'G1'),
  row(d, '11:00', '12:00', 'Optics Lab', 'A107', 'G2'), row(d, '12:00', '13:00', 'Ceramics', 'W105')]);

for (const viewport of [{ width: 360, height: 780 }, { width: 1440, height: 900 }]) {
  for (const { group, labs, others } of [{ group: 'G2', labs: ['Optics'], others: ['Robotics'] }, { group: 'C1', labs: [], others: ['Robotics', 'Optics'] }]) {
    test(`At ${viewport.width} px a student in ${group} saves the lectures and ${labs.length ? 'only their own lab' : 'nobody else\'s lab'}`, async ({ page }) => {
      await openReview(page, viewport, LAB_GROUPS, group === 'C1' ? { cos_profile: JSON.stringify({ name: 'Asha', batch: 'C1' }) } : {});
      if (group === 'G2') await sheet(page).locator('[data-group="G2"]').click();
      else await expect(sheet(page)).toContainText('This sheet has labs for G1, G2 only.');
      await expect(sheet(page)).toContainText(`Lab group ${group}`);
      await noChecks(page);   // labs at the same time for two groups are no clash
      await save(page);
      await expect.poll(async () => ((await savedTimetable(page))[2] || []).map((c: { subject: string }) => c.subject.replace(/ Lab$/, '')))
        .toEqual(['Algebra', ...labs, 'Ceramics']);

      await page.getByRole('button', { name: 'Keep all' }).click();   // the messy desk's old subjects
      const today = page.locator('#page-dashboard');
      // A phone folds the third class, so the count speaks for the lectures.
      await expect(today).toContainText(`0 of ${2 + labs.length} marked`);
      for (const name of ['Algebra', ...labs]) await expect(today).toContainText(name);
      for (const name of others) await expect(today).not.toContainText(name);
    });
  }
}

test('a sheet with labs for one group: a student in another picks theirs from a short list', async ({ page }) => {
  await openReview(page, PHONE, LAB_GROUPS.filter((r: any) => !r.batches?.includes('G2')));
  await button(page, /^Another group/).click();
  await sheet(page).locator('[data-group="B2"]').click();
  await expect(sheet(page)).toContainText('Lab group B2');
  await expect(sheet(page)).toContainText('This sheet has labs for G1 only.');
  await button(page, 'Change').click();
  await button(page, 'Go back').click();
  await heading(page, 'Is this your week?');
  await save(page);
  expect((await savedTimetable(page))[1].map((c: any) => c.subject)).toEqual(['Algebra', 'Ceramics']);
});

// ── What are you saving? ──────────────────────────────────────
test('a phone with semesters asks what is being saved on its own screen, and saves only after an answer', async ({ page }) => {
  await page.addInitScript(() => { (window as any).CD_SEMESTER_LOCAL = true; });
  await openReview(page, PHONE, [SCAN[0], SCAN[3]]);
  const before = JSON.stringify(await savedTimetable(page));
  await button(page, 'Add to my desk').click();
  await heading(page, 'What are you saving?');
  expect(await layoutFaults(page)).toEqual([]);
  await expect(sheet(page).locator('[data-term-save]')).toBeDisabled();
  await button(page, 'Go back').click();
  await heading(page, 'Is this your week?');
  await button(page, 'Add to my desk').click();
  await sheet(page).getByRole('radio', { name: /Changes for this semester/ }).check();
  expect(JSON.stringify(await savedTimetable(page))).toBe(before);
  await button(page, 'Save timetable changes').click();
  await page.locator('#app-confirm-backdrop').getByRole('button', { name: 'Replace timetable' }).click();
  await expect(sheet(page)).toHaveCount(0);
  expect((await savedTimetable(page))[2]).toHaveLength(1);
});

// ── The photo itself ──────────────────────────────────────────
// A drawn "photo": white, with one solid block where the first class was read. Drawn before the
// app opens: a first visit would keep the real reader, and the stand-in would never be asked for.
const drawnPage = (page: Page) => page.evaluate(() => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [1200, 800];
  const x = c.getContext('2d')!;
  x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 800);
  x.fillStyle = '#c00'; x.fillRect(400, 300, 160, 60);
  return c.toDataURL('image/png');
});
const middlePixel = (page: Page) => sheet(page).locator('canvas').evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3));

for (const viewport of [PHONE, LAPTOP]) {
  test(`At ${viewport.width} px a check shows that piece of the photo, and it goes when the review closes`, async ({ page }) => {
    const drawn = await drawnPage(page);
    const sent: string[] = [];
    page.on('request', (r) => { if (r.method() !== 'GET') sent.push(r.url()); });
    await scanWith(page, viewport, { page: drawn, needsReview: 'device', schedule: [
      { ...SCAN[0], subjectInferred: true, photo: { x0: 400, y0: 300, x1: 560, y1: 360 } }, { ...SCAN[1], isUncertain: true }, SCAN[3]] });
    await heading(page, 'Is this your week?');
    await expect(sheet(page)).toContainText(/Read on this (phone|computer|tablet), so give it a look\./);
    await expect(sheet(page).getByRole('img', { name: 'This class in your photo' })).toBeVisible();
    await expect.poll(() => middlePixel(page)).toEqual([204, 0, 0]);
    expect(await layoutFaults(page)).toEqual([]);
    await button(page, 'Fix it').click();
    await expect.poll(() => middlePixel(page)).toEqual([204, 0, 0]);
    expect(await layoutFaults(page)).toEqual([]);
    await button(page, 'Go back').click();
    await button(page, 'Yes').click();
    await expect(check(page)).toContainText('2 of 2');
    await expect(sheet(page).locator('canvas')).toHaveCount(0);   // this one's place is not known
    expect(sent).toEqual([]);
    expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('data:image');
  });
}

const WEAK = WEEK.filter((r) => ['Wed', 'Fri', 'Sat', 'Tue'].includes(r.day)).map((r) => ({ ...r, isUncertain: true, batches: [] }));
test('the piece shown is the photo itself, not the reader’s high-contrast copy, and lines up with it', async ({ page }) => {
  await openApp(page, PHONE);
  const seen = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    [c.width, c.height] = [1500, 900];
    const x = c.getContext('2d')!;
    x.fillStyle = '#f4e9c8';
    x.fillRect(0, 0, 1500, 900);
    x.fillStyle = '#8c1d1d';
    [200, 400, 600].forEach((y) => x.fillRect(300, y, 900, 40));   // red writing on cream paper
    const { createTimetableOcr } = await import(/* @vite-ignore */ `${location.origin}/timetable-ocr.js`);
    const report: any = {};
    const read = await createTimetableOcr({}).preprocessImageForOCR(c.toDataURL().split(',')[1], 'image/png', report);
    const at = (src: string) => new Promise<any>((done) => {
      const i = new Image();
      i.onload = () => {
        const k = document.createElement('canvas');
        [k.width, k.height] = [i.width, i.height];
        const g = k.getContext('2d')!;
        g.drawImage(i, 0, 0);
        const px = g.getImageData(0, 0, i.width, i.height).data;
        const first = px.findIndex((v, n) => n % 4 === 1 && v < 110);
        done({ size: [i.width, i.height], firstDark: [Math.round((first >> 2) % i.width / 4), Math.round(((first >> 2) / i.width | 0) / 4)], pixel: [...px.slice(first - 1 + 40, first + 2 + 40)] });
      };
      i.src = src;
    });
    return { read: await at(read), photo: await at(report.page) };
  });
  expect(seen.photo.size).toEqual(seen.read.size);
  expect(seen.photo.firstDark).toEqual(seen.read.firstDark);
  const [r, g, b] = seen.photo.pixel;
  expect(r - Math.max(g, b)).toBeGreaterThan(60);   // still red
  expect(new Set(seen.read.pixel).size).toBe(1);    // the copy it reads is grey
});

test('a weak read says so first: a better photo leads, and what it did read is one tap away', async ({ page }) => {
  await scanWith(page, PHONE, { problem: 'unreadable', needsReview: 'device', schedule: WEAK });
  await heading(page, 'This is all it could read');
  await expect(sheet(page)).toContainText('Take the photo closer and in good light.');
  await expect(sheet(page).locator('.ttp-wk-none')).toHaveCount(2);
  await noChecks(page);
  await expect(button(page, 'Add to my desk')).toHaveCount(0);
  expect(await layoutFaults(page)).toEqual([]);
  await button(page, 'Check these 9 classes').click();
  await heading(page, 'Is this your week?');
  await expect(check(page)).toContainText('1 of 9');
});

for (const { problem, title, says, first, second } of [
  { problem: 'unreadable', title: 'Too small to read', says: /This is what the (phone|computer|tablet) saw\. Take it closer and in good light, or screenshot the original file\./, first: 'Use a different photo', second: 'Type it in instead' },
  { problem: 'across', title: 'The days run across the top', says: /This (phone|computer|tablet) can only read sheets with the days down the side\./, first: 'Type it in instead', second: 'Use a different photo' },
  { problem: 'shared', title: 'Several classes on one sheet', says: /This (phone|computer|tablet) can only read one\. If yours has its own table, crop the photo to it\./, first: 'Type it in instead', second: 'Use a different photo' }]) {
  test(`"${title}" shows that part of the photo and the way that helps first`, async ({ page }) => {
    await scanWith(page, PHONE, { page: await drawnPage(page), problem, spot: { x0: 240, y0: 255, x1: 720, y1: 405 }, needsReview: 'device', schedule: [] });
    const screen = page.locator('#tt-upload-error-backdrop');
    await expect(screen.getByRole('heading', { name: title })).toBeVisible();
    await expect(screen).toContainText(says);
    await expect(screen).not.toContainText('online');   // it helped with 1 of 6 such pictures
    await expect(screen.getByRole('img', { name: 'Part of your photo' })).toBeVisible();
    await expect.poll(() => screen.locator('canvas').evaluate((c: HTMLCanvasElement) => [...c.getContext('2d')!.getImageData(c.width >> 1, c.height >> 1, 1, 1).data].slice(0, 3))).toEqual([204, 0, 0]);
    await expect(screen.locator('.btn-primary')).toHaveText(first);
    await screen.getByRole('button', { name: second, exact: true }).click();
    await expect(screen).toHaveCount(0);
  });
}

test('a weak read with only breaks in it has nothing to check, so it says what went wrong', async ({ page }) => {
  await scanWith(page, PHONE, { page: await drawnPage(page), problem: 'unreadable', spot: { x0: 240, y0: 255, x1: 720, y1: 405 }, needsReview: 'device',
    schedule: [{ day: 'Mon', time: '12:00', end: '12:45', subject: 'Recess', type: 'off' }] });
  await expect(page.locator('#tt-upload-error-backdrop').getByRole('heading', { name: 'Too small to read' })).toBeVisible();
  await expect(sheet(page)).toHaveCount(0);
});

test('The photo picker leads recovery for an empty local read, while a temporary failure offers retry first', async ({ page }) => {
  await page.goto('/');
  const error = page.locator('#tt-upload-error-backdrop');
  for (const preferNewPhoto of [true, false]) {
    await page.evaluate((prefer) => (window as any).showTimetableUploadErrorModal('No classes', 'data', 'image/png', prefer), preferNewPhoto);
    const action = error.getByRole('button').first();
    await expect(action).toHaveText(preferNewPhoto ? 'Use a different photo' : 'Try this photo again');
    await expect(action).toHaveClass(/btn-primary/);
    await expect(error.getByRole('button', { name: 'Type it in instead' })).toBeVisible();
  }
});
