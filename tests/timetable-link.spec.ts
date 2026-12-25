import { test, expect, type Page } from '@playwright/test';
import { deflateRawSync } from 'zlib';
import { MESSY_FLAGS } from './messy-desk.mjs';

// Timetable link (docs/superpowers/specs/2026-12-10-timetable-link.md): one
// student sends the class timetable as a link; a classmate opens it and gets
// the scan review, and nothing is saved before Save.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

const NOW = '2026-12-09T12:00:00+05:30';

const LECTURE = ['10:00', '11:00', 'Data Structures', 'CS301', 'lecture', 'B-204', 'Prof. Rao', []];
const LAB_B1 = ['13:30', '15:30', 'DS Lab', 'CSL301', 'lab', 'Lab 2', 'Prof. Lab', ['B1']];
const LAB_B2 = ['13:30', '15:30', 'DS Lab', 'CSL301', 'lab', 'Lab 3', 'Prof. Lab', ['B2']];

function linkCode(t: Record<string, unknown[]>, g: string[]) {
  const json = JSON.stringify({ v: 1, d: '2026-12-03', g, t });
  return deflateRawSync(Buffer.from(json)).toString('base64url');
}

async function seed(page: Page, data: Record<string, string> = {}) {
  await page.clock.install({ time: new Date(NOW) });
  await page.addInitScript((d) => {
    // The Copy path is what these tests check; a phone's share sheet can't run headless.
    try { delete (Navigator.prototype as any).share; } catch (_) { /* not there */ }
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, data);
}

const saved = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable') || 'null'));
const review = (page: Page) => page.locator('#tt-preview-backdrop');
const pickGroup = (page: Page, g: string) => review(page).locator(`[data-group="${g}"]`).click();
const addToDesk = (page: Page) => review(page).getByRole('button', { name: 'Add to my desk' }).click();

test('a new student opens a link: the review shows instead of the welcome, and two taps keep General + their lab', async ({ page }) => {
  await seed(page);
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1, LAB_B2] }, ['B1', 'B2'])}`);
  await expect(review(page)).toBeVisible();
  await expect(review(page).getByRole('heading', { name: 'Your class timetable' })).toBeVisible();
  await expect(page.getByTestId('tt-link-note')).toContainText('Shared by a classmate on 3 Dec');
  await expect(page.locator('#onboarding-backdrop')).toHaveCount(0);
  expect(page.url()).not.toContain('tt=');
  expect(await saved(page)).toBeNull();

  await pickGroup(page, 'B2');
  await expect(page.locator('.tt-link-miss')).toHaveCount(0);
  await addToDesk(page);
  await expect(review(page)).toBeHidden();

  const tt = await saved(page);
  // Subject names go through the same clean-up as any scan; groups and rooms must survive as sent.
  const mon = (tt[1] || []).map((c: any) => `${(c.batches || []).join()}|${c.room}`);
  expect(mon).toEqual(['|B-204', 'B2|Lab 3']);
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_profile') || '{}'));
  expect(profile.batch).toBe('B2');
  // After a link, the save toast offers no "Send" (only a photo scan does).
  await expect(page.getByRole('button', { name: 'Send to your class' })).toHaveCount(0);
});

test('a B2 student opening a link with only B1 labs is told so', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS, cos_profile: JSON.stringify({ name: 'Asha', batch: 'B2' }) });
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1] }, ['B1'])}`);
  await expect(review(page)).toBeVisible();
  await expect(page.locator('.tt-link-miss')).toContainText('This link has labs for B1 only.');
  await expect(page.getByTestId('tt-link-note')).toContainText('ask someone in B2 for their link');
});

test('a broken link shows a message and saves nothing', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS });
  await page.goto('/#tt=AAAAAAAAAAAAAAAAAAAAAAAA');
  await expect(page.locator('.toast-line1', { hasText: 'This timetable link is broken or incomplete. Ask for it again.' })).toBeVisible();
  await expect(review(page)).toHaveCount(0);
});

test('pasting a WhatsApp message with the link opens the review (the iPhone route)', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showAddTimetableChoice === 'function');
  await page.evaluate(() => (window as any).showAddTimetableChoice());
  await page.getByRole('button', { name: 'A classmate sent a link? Paste it' }).click();
  const msg = `[03/12/26, 9:14 PM] Riya: Our class timetable for Clarity Desk. Open this to add it without scanning: https://claritydesk.web.app/#tt=${linkCode({ Tue: [LECTURE] }, [])}`;
  await page.getByTestId('wa-paste').fill(msg);
  await expect(review(page)).toBeVisible();
  await expect(page.getByTestId('wa-import-modal')).toHaveCount(0);
  await expect(review(page)).toContainText('Data Structures');
});

test('Send to your class from the Timetable page copies a link that opens on another phone', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const tt = { 0: [], 1: [
    { subject: 'Data Structures', code: 'CS301', time: '10:00', end: '11:00', type: 'lecture', batches: [], room: 'B-204', teacher: 'Prof. Rao', cid: 'secretid1' },
    { subject: 'DS Lab', code: 'CSL301', time: '13:30', end: '15:30', type: 'lab', batches: ['B1'], room: 'Lab 2', teacher: 'Prof. Lab' }
  ], 2: [], 3: [], 4: [], 5: [], 6: [] };
  await seed(page, { ...MESSY_FLAGS, cos_profile: JSON.stringify({ name: 'Riya', batch: 'B1' }), cos_user_batch: 'B1', cos_custom_timetable: JSON.stringify(tt) });
  await page.goto('/#timetable');
  await page.locator('#page-timetable .sj-manage summary').click();
  await page.getByRole('button', { name: 'Send to your class' }).click();
  const sheet = page.getByTestId('tt-send-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet).toContainText('It has labs for B1 only.');
  await sheet.getByRole('button', { name: 'Copy link' }).click();
  await expect(page.locator('.toast-line1', { hasText: 'Link copied. Paste it in your class group.' })).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const url = text.slice(text.indexOf('http'));
  expect(url).toContain('#tt=');
  expect(text).not.toContain('secretid1');

  // A classmate's phone: a fresh browser with nothing saved.
  const other = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });
  const p2 = await other.newPage();
  await p2.goto(url);
  await expect(p2.locator('#tt-preview-backdrop')).toBeVisible();
  await expect(p2.locator('#tt-preview-backdrop [data-group="B1"]')).toBeVisible();
  await other.close();
});

test('after a photo scan is saved, its toast sends the whole read (every lab group)', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seed(page, { ...MESSY_FLAGS, cos_push_device: JSON.stringify({ prompted: true }), cos_profile: JSON.stringify({ name: 'Riya', batch: 'B1' }) });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
  await page.evaluate(() => (window as any).showTimetablePreviewModal([
    { day: 'Mon', time: '10:00', end: '11:00', subject: 'Data Structures', code: 'CS301', type: 'lecture', batches: [] },
    { day: 'Mon', time: '13:30', end: '15:30', subject: 'DS Lab', code: 'CSL301', type: 'lab', batches: ['B1'] },
    { day: 'Mon', time: '13:30', end: '15:30', subject: 'DS Lab', code: 'CSL301', type: 'lab', batches: ['B2'] }
  ], { fromScan: true }));
  await addToDesk(page);
  const saved1 = await saved(page);
  expect((saved1[1] || []).length).toBe(2);   // only B1's lab is saved on this phone
  await page.getByRole('button', { name: 'Send to your class' }).click();
  const sheet = page.getByTestId('tt-send-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('.tt-send-note')).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Copy link' }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const code = text.split('#tt=')[1];
  const groups = await page.evaluate(async (c) => {
    const b64 = c.replace(/-/g, '+').replace(/_/g, '/');
    const bin = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), ch => ch.charCodeAt(0));
    const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return JSON.parse(await new Response(s).text()).g;
  }, code);
  expect(groups).toEqual(['B1', 'B2']);
});

// Pre-rollout review (11 Dec 2026), demo timetable: the B1 student saves
// General + Lab 1, and a B2 classmate opening the post-scan toast link
// reviews and saves General + Lab 2. The link holds no marks, name or ids.
test('demo timetable: B1 keeps General + Lab 1, the toast link gives a B2 classmate General + Lab 2', async ({ page, context, browser }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await seed(page, {
    ...MESSY_FLAGS, cos_push_device: JSON.stringify({ prompted: true }),
    cos_profile: JSON.stringify({ name: 'Riya', batch: 'B1' }),
    cos_attendance: JSON.stringify({ '2026-12-07': { CN201_1015: 'attended' } }),
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
  await page.evaluate(() => (window as any).showTimetablePreviewModal([
    { day: 'Mon', time: '09:00', end: '10:00', subject: 'Database Management Systems', code: 'DBMS202', room: 'B-101', type: 'lecture', batches: [] },
    { day: 'Mon', time: '10:15', end: '11:15', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture', batches: [] },
    { day: 'Mon', time: '11:30', end: '13:00', subject: 'Computer Networks Lab', code: 'CN201', room: 'Lab 1', type: 'lab', batches: ['B1'] },
    { day: 'Mon', time: '11:30', end: '13:00', subject: 'Computer Networks Lab', code: 'CN201', room: 'Lab 2', type: 'lab', batches: ['B2'] },
    { day: 'Tue', time: '14:00', end: '15:00', subject: 'Probability and Statistics', code: 'PS203', room: 'A-205', type: 'lecture', batches: [] },
    { day: 'Fri', time: '09:30', end: '10:30', subject: 'Computer Networks', code: 'CN201', room: 'A-204', type: 'lecture', batches: [] },
  ], { fromScan: true }));
  await expect(review(page)).toContainText('Lab group B1');   // known from the profile, so it is not asked
  await addToDesk(page);
  await expect(review(page)).toBeHidden();
  const mine = await saved(page);
  expect((mine[1] || []).map((c: any) => `${(c.batches || []).join()}|${c.room}`)).toEqual(['|B-101', '|A-204', 'B1|Lab 1']);

  await page.getByRole('button', { name: 'Send to your class' }).click();
  await page.getByTestId('tt-send-sheet').getByRole('button', { name: 'Copy link' }).click();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  const url = text.slice(text.indexOf('http'));
  const payload = await page.evaluate(async (c) => {
    const b64 = c.replace(/-/g, '+').replace(/_/g, '/');
    const bin = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), ch => ch.charCodeAt(0));
    const s = new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return new Response(s).text();
  }, url.split('#tt=')[1]);
  expect(Object.keys(JSON.parse(payload)).sort()).toEqual(['d', 'g', 't', 'v']);
  expect(payload).not.toMatch(/Riya|attended|cid|CN201_1015/);

  // The B2 classmate's phone: a fresh browser with nothing saved.
  const other = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });
  const p2 = await other.newPage();
  await p2.goto(url);
  const r2 = p2.locator('#tt-preview-backdrop');
  await expect(r2).toBeVisible();
  await pickGroup(p2, 'B2');
  await addToDesk(p2);
  await expect(r2).toBeHidden();
  const theirs = await p2.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable') || 'null'));
  expect((theirs[1] || []).map((c: any) => `${(c.batches || []).join()}|${c.room}`)).toEqual(['|B-101', '|A-204', 'B2|Lab 2']);
  expect((theirs[5] || []).map((c: any) => `${c.time}|${c.room}`)).toEqual(['09:30|A-204']);
  await other.close();
});

// ── The short review (handoff 02, slice B): one question, the next college day, Save ──
const WEEK = {
  Mon: [LECTURE, LAB_B1, LAB_B2],
  Wed: [['09:00', '10:00', 'Computer Networks', 'CS303', 'lecture', 'B-110', '', []], ['14:00', '16:00', 'OS Lab', 'CSL302', 'lab', '', '', ['B1']], ['14:00', '16:00', 'CN Lab', 'CSL303', 'lab', 'Lab 5', '', ['B2']]],
};

test('each lab group shows its next lab, and picking one shows the next college day before saving', async ({ page }) => {
  await seed(page);   // Wednesday 9 Dec, 12:00
  await page.goto(`/#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await expect(review(page).getByRole('heading', { name: 'Which lab group are you in?' })).toBeVisible();
  await expect(review(page).locator('[data-group="B2"]')).toHaveText(/Lab\s*Today, 2:00 PM$/);   // "Lab" once
  await expect(review(page).getByRole('button', { name: 'Add to my desk' })).toHaveCount(0);
  await expect(review(page).getByRole('button', { name: /Another group/ })).toHaveCount(0);

  await pickGroup(page, 'B2');
  await expect(review(page).getByRole('heading', { name: 'Today' })).toBeFocused();
  const rows = review(page).locator('.c2-row');
  await expect(rows).toHaveCount(2);
  await expect(rows.nth(1)).toContainText('Lab 5');
  await expect(rows.nth(1)).toContainText('In 2h 00m');
  expect(await saved(page)).toBeNull();
  for (const b of await review(page).getByRole('button').all()) expect(Math.round((await b.boundingBox())!.height * 10) / 10).toBeGreaterThanOrEqual(44);

  await review(page).getByRole('button', { name: 'Change' }).click();
  await pickGroup(page, 'B1');
  await expect(review(page)).toContainText('Lab group B1');
});

test('a subject named C++ is one lab, not two joined with a plus', async ({ page }) => {
  await page.setViewportSize({ width: 393, height: 852 });
  await seed(page);
  const cpp = ['14:00', '16:00', 'Object Oriented Programming Using C++', 'OOP', 'lab', '', '', ['B2']];
  await page.goto(`/#tt=${linkCode({ Wed: [cpp] }, ['B2'])}`);
  await expect(review(page).locator('[data-group="B2"]')).toContainText('OOP Lab');
  await expect(review(page)).not.toContainText('2 labs');
});

test('after the last class today, the preview is the next day with classes', async ({ page }) => {
  await seed(page);
  await page.goto(`/#tt=${linkCode({ Mon: WEEK.Mon, Wed: [['09:00', '10:00', 'Computer Networks', 'CS303', 'lecture', 'B-110', '', []]] }, ['B1', 'B2'])}`);
  await pickGroup(page, 'B1');
  await expect(review(page).getByRole('heading', { name: 'Monday' })).toBeVisible();
});

test('Not sure adds every group, says so, and Today asks for the group', async ({ page }) => {
  await seed(page);
  await page.goto(`/#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await review(page).getByRole('button', { name: /Not sure/ }).click();
  await expect(review(page)).toContainText('Every group’s labs are added. Today will ask for your group.');
  await addToDesk(page);
  await expect(review(page)).toHaveCount(0);
  const tt = await saved(page);
  expect([tt[1].length, tt[3].length]).toEqual([3, 3]);
  await expect(page.locator('#page-dashboard')).toContainText('Which lab group are you in?');
});

test('Not sure does not promise a question the student already skipped on Today', async ({ page }) => {
  await seed(page, { cos_notified_history: JSON.stringify({ onb_group_skip: true }) });
  await page.goto(`/#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await review(page).getByRole('button', { name: /Not sure/ }).click();
  await expect(review(page)).toContainText('Every group’s labs are added.');
  await expect(review(page)).not.toContainText('Today will ask');
});

test('a class turned into "Not a subject" is named before saving, and can be put back', async ({ page }) => {
  await seed(page);
  const ncc = ['15:00', '16:00', 'NCC', '', 'lecture', '', '', []];
  await page.goto(`/#tt=${linkCode({ Wed: [LECTURE, ncc] }, [])}`);
  await expect(review(page)).toContainText('Not counted as a class: NCC.');
  await review(page).getByRole('button', { name: 'Check the class' }).click();
  await expect(review(page).locator('[data-row]')).toHaveCount(2);
  await review(page).getByRole('button', { name: /NCC/ }).click();
  await review(page).getByRole('button', { name: 'More details' }).or(review(page).getByLabel('Type')).first().click();
  await review(page).getByLabel('Type').selectOption('lecture');
  await review(page).getByRole('button', { name: 'Done' }).click();
  await expect(review(page)).not.toContainText('Not counted as a class');
  await addToDesk(page);
  expect((await saved(page))[3].map((c: any) => c.subject)).toContain('NCC');
});

test('during a holiday with no end, the preview is a usual day, never "Today"', async ({ page }) => {
  await seed(page, { cos_holiday: JSON.stringify({ on: true, since: '2026-12-01' }) });
  await page.goto(`/#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await expect(review(page).locator('[data-group="B2"]')).toHaveText(/Lab\s*A usual Wednesday, 2:00 PM$/);
  await pickGroup(page, 'B2');
  await expect(review(page).getByRole('heading', { name: 'A usual Wednesday' })).toBeVisible();
  await expect(review(page).locator('.c2-st')).toHaveCount(0);
});

test('Not sure does not promise Today will ask in self-study mode', async ({ page }) => {
  await seed(page, { cos_profile: JSON.stringify({ name: 'Riya', studyMode: 'self' }) });
  await page.goto(`/#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await review(page).getByRole('button', { name: /Not sure/ }).click();
  await expect(review(page)).toContainText('Every group’s labs are added.');
  await expect(review(page)).not.toContainText('Today will ask');
});

test('a phone that already has a lab group is not offered Not sure, which would keep that group', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS, cos_profile: JSON.stringify({ name: 'Asha', batch: 'B1' }) });
  await page.goto(`/#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await review(page).getByRole('button', { name: 'Change' }).click();
  await expect(review(page).locator('[data-group]')).toHaveCount(2);
  await expect(review(page).getByRole('button', { name: /Not sure/ })).toHaveCount(0);
});

test('a ninth lab group is not called missing', async ({ page }) => {
  await seed(page);
  const groups = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'C1', 'C2', 'C3'];
  const labs = groups.map(g => ['14:00', '16:00', 'OS Lab', 'CSL302', 'lab', '', '', [g]]);
  await page.goto(`/#tt=${linkCode({ Wed: labs }, groups)}`);
  await pickGroup(page, 'C3');
  await expect(review(page).locator('.c2-row')).toHaveCount(1);
  await expect(page.locator('.tt-link-miss')).toHaveCount(0);
});

test('a lab group saved only in the older place is known too: no question, and the warning shows', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS, cos_user_batch: JSON.stringify('B2') });
  const labB3 = [...LAB_B1.slice(0, 7), ['B3']];
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1, labB3] }, ['B1', 'B3'])}`);
  await expect(review(page)).toContainText('Lab group B2');
  await expect(page.locator('.tt-link-miss')).toContainText('This link has labs for B1, B3 only.');
});

test('a lab group with nothing but breaks in the link can’t save an empty timetable', async ({ page }) => {
  await seed(page, { ...MESSY_FLAGS, cos_profile: JSON.stringify({ name: 'Asha', batch: 'B2' }) });
  const recess = ['12:00', '12:45', 'Recess', '', 'off', '', '', []];
  await page.goto(`/#tt=${linkCode({ Mon: [LAB_B1, recess] }, ['B1'])}`);
  await expect(review(page)).toContainText('This link has no classes for lab group B2.');
  await expect(review(page).getByRole('button', { name: 'Add to my desk' })).toHaveCount(0);
  await review(page).getByRole('button', { name: 'Open the full list' }).click();
  await expect(review(page).getByRole('button', { name: 'Add a class' })).toBeVisible();
  await expect(review(page).getByRole('button', { name: 'Add to my desk' })).toHaveCount(0);
  expect(await saved(page)).toBeNull();
});

test('a link with no labs skips the question: one tap', async ({ page }) => {
  await seed(page);
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE], Wed: [['15:00', '16:00', 'Computer Networks', 'CS303', 'lecture', 'B-110', '', []]] }, [])}`);
  await expect(review(page).getByRole('heading', { name: 'Today' })).toBeVisible();
  await expect(review(page)).not.toContainText('Lab group');
  await addToDesk(page);
  expect((await saved(page))[1]).toHaveLength(1);
});

test('a link with one group only offers the other groups on their own screen, with the warning', async ({ page }) => {
  await seed(page);
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1] }, ['B1'])}`);
  await review(page).getByRole('button', { name: /Another group/ }).click();
  await expect(review(page).getByRole('heading', { name: 'Which lab group are you in?' })).toBeFocused();
  await expect(review(page).locator('[data-group="B1"]')).toHaveCount(0);
  await pickGroup(page, 'B2');
  await expect(page.locator('.tt-link-miss')).toContainText('This link has labs for B1 only.');
  await addToDesk(page);
  expect((await saved(page))[1]).toHaveLength(1);
});

test('a row that can’t be saved opens that class at the field to fix', async ({ page }) => {
  await seed(page);
  const backwards = ['16:00', '15:00', 'Computer Networks', 'CS303', 'lecture', 'B-110', '', []];
  await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1, LAB_B2], Tue: [backwards] }, ['B1', 'B2'])}`);
  await pickGroup(page, 'B2');
  await addToDesk(page);
  await expect(review(page)).toContainText('the end time must be after the start time');
  await expect(review(page).getByRole('heading', { name: 'Tuesday, 4:00 PM' })).toBeVisible();
  const end = review(page).getByLabel('Ends');
  await expect(end).toBeFocused();
  expect(await saved(page)).toBeNull();
  await end.fill('5:00 PM');
  await end.blur();
  await review(page).getByRole('button', { name: 'Done' }).click();
  await addToDesk(page);
  expect((await saved(page))[2]).toHaveLength(1);
});

test('Check all opens every class, each one can be changed, and a saved timetable still asks before it is replaced', async ({ page }) => {
  const old = { 0: [], 1: [{ subject: 'Physics', code: 'PH1', time: '08:00', end: '09:00', type: 'lecture', batches: [], room: '', teacher: '' }], 2: [], 3: [], 4: [], 5: [], 6: [] };
  await seed(page, { ...MESSY_FLAGS, cos_profile: JSON.stringify({ name: 'Asha', batch: 'B2' }), cos_custom_timetable: JSON.stringify(old) });
  await page.goto(`/#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  // The phone knows its lab group, so it is picked already.
  await expect(review(page)).toContainText('Lab group B2');
  await addToDesk(page);
  await expect(page.getByText('Replace your saved timetable?')).toBeVisible();
  expect((await saved(page))[1][0].subject).toBe('Physics');
  await page.getByRole('button', { name: 'Cancel' }).last().click();
  await review(page).getByRole('button', { name: 'Check all 4 classes' }).click();
  await expect(review(page).locator('[data-row]')).toHaveCount(4);
  await review(page).locator('[data-row]').first().click();
  await expect(review(page).getByLabel('Subject')).toBeEditable();
});

// ── The reminder offer waits for a later day (handoff 02, slice C) ──
const offer = (page: Page) => page.locator('#reminder-sheet-backdrop');
const pushDevice = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_push_device') || '{}'));
const DAILY = Object.fromEntries(['Mon', 'Wed', 'Thu', 'Fri'].map(d => [d, [LECTURE, LAB_B1, LAB_B2]]));
async function saveFromLink(page: Page) {
  await page.goto(`/#tt=${linkCode(DAILY, ['B1', 'B2'])}`);
  await pickGroup(page, 'B2');
  await addToDesk(page);
  await expect(review(page)).toHaveCount(0);
}
async function openAt(page: Page, when: string) {
  await page.clock.setSystemTime(new Date(when));
  await page.goto('/');
  await page.reload();
  await page.clock.runFor(3000);
}

test('after a link, nothing covers Today, and reminders are offered once on a later day with a class to come', async ({ page }) => {
  await seed(page);
  await saveFromLink(page);   // Wednesday 9 Dec, 12:00
  await page.clock.runFor(5000);
  await expect(page.locator('.modal-backdrop')).toHaveCount(0);
  await expect(page.locator('#install-banner')).toHaveCount(0);
  expect(await pushDevice(page)).toEqual({ offerAfter: '2026-12-09' });

  await openAt(page, '2026-12-09T12:30:00+05:30');   // the same day
  await expect(offer(page)).toHaveCount(0);
  await openAt(page, '2026-12-10T18:00:00+05:30');   // the next day, classes over
  await expect(offer(page)).toHaveCount(0);
  await openAt(page, '2026-12-11T08:00:00+05:30');   // Friday morning
  await expect(offer(page)).toBeVisible();
  await offer(page).getByRole('button').last().click();
  await expect(offer(page)).toHaveCount(0);
  // Chrome can say late that the app is installable: the card still waits for the next open.
  await page.evaluate(() => {
    const p = JSON.parse(localStorage.getItem('cos_install_prompt') || '{}');
    localStorage.setItem('cos_install_prompt', JSON.stringify({ ...p, opens: 9 }));
    window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: async () => {}, userChoice: Promise.resolve({ outcome: 'dismissed' }) }));
  });
  await page.clock.runFor(60000);
  await expect(page.locator('#install-banner')).toHaveCount(0);
  await openAt(page, '2026-12-14T08:00:00+05:30');   // asked once, ever
  await expect(offer(page)).toHaveCount(0);
});

test('the later offer stays quiet on a holiday and over another timetable link', async ({ page }) => {
  await seed(page);
  await saveFromLink(page);
  await page.evaluate(() => localStorage.setItem('cos_holiday', JSON.stringify({ on: true, since: '2026-12-10', until: '2026-12-11' })));
  await openAt(page, '2026-12-10T08:00:00+05:30');
  await expect(offer(page)).toHaveCount(0);
  await page.clock.setSystemTime(new Date('2026-12-11T08:00:00+05:30'));
  await page.goto('about:blank');
  await page.goto(`/#tt=${linkCode(DAILY, ['B1', 'B2'])}`);
  await expect(review(page)).toBeVisible();
  await page.clock.runFor(3000);
  await expect(offer(page)).toHaveCount(0);
  expect((await pushDevice(page)).prompted).toBeUndefined();
});

test('a sheet the student opened first keeps the later offer for another time', async ({ page }) => {
  await seed(page);
  await saveFromLink(page);
  await page.clock.setSystemTime(new Date('2026-12-10T08:00:00+05:30'));
  await page.goto('/');
  await page.reload();
  await page.evaluate(() => (window as any).showAddTaskModal());
  await page.clock.runFor(5000);
  await expect(offer(page)).toHaveCount(0);
  expect((await pushDevice(page)).prompted).toBeUndefined();
});

test('an open class sheet on Today keeps the later offer for another time', async ({ page }) => {
  await seed(page);
  await saveFromLink(page);
  await page.clock.setSystemTime(new Date('2026-12-10T08:00:00+05:30'));
  await page.goto('/');
  await page.reload();
  await page.locator('#page-dashboard .c2-face').first().click();
  await expect(page.locator('body.c2-sheeted')).toHaveCount(1);
  await page.clock.runFor(5000);
  await expect(offer(page)).toHaveCount(0);
  expect((await pushDevice(page)).prompted).toBeUndefined();
});

test('a dated task on the first day still offers reminders at once', async ({ page }) => {
  await seed(page);
  await saveFromLink(page);
  await page.evaluate(() => (window as any).showAddTaskModal());
  await page.locator('#task-title').fill('DBMS assignment');
  await page.locator('#task-subject').selectOption({ index: 1 });
  await page.locator('#task-due').fill('2026-12-15');
  await page.getByTestId('task-save').click();
  await page.clock.runFor(1500);
  await expect(offer(page)).toBeVisible();
});

// Opening a link takes #tt= out of the address, so the in-app browser's ways out
// used to point at an empty app. They come before saving, and carry the timetable.
const INSTAGRAM_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A145F Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.0.0 Mobile Safari/537.36 Instagram 312.0.0.34.111 Android';
const INSTAGRAM_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0';
const CHROME_ANDROID = 'Mozilla/5.0 (Linux; Android 13; SM-A145F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';
const INTENT_END = '#Intent;scheme=https;package=com.android.chrome;end';

test.describe('inside Instagram', () => {
  test.use({ userAgent: INSTAGRAM_ANDROID });
  const inAppCard = (page: Page) => page.locator('#inapp-banner');
  const chromeLink = (page: Page) => inAppCard(page).getByRole('link', { name: 'Open in Chrome' });

  test('Open in Chrome comes first and carries the timetable, and so does the card after closing', async ({ page, context, browser, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const code = linkCode({ Mon: [LECTURE, LAB_B1, LAB_B2] }, ['B1', 'B2']);
    await seed(page);
    await page.goto(`/#tt=${code}`);
    await expect(review(page).getByRole('heading', { name: 'Open this in Chrome' })).toBeVisible();
    // Android reads the options after the last '#'; everything before it is the page to open.
    const want = `intent://${new URL(baseURL!).host}/#tt=${code}${INTENT_END}`;
    expect(await review(page).getByRole('link', { name: 'Open in Chrome' }).getAttribute('href')).toBe(want);

    await review(page).getByRole('button', { name: 'Close' }).click();
    await page.clock.runFor(1500);
    await expect(inAppCard(page)).toBeVisible();
    expect(await chromeLink(page).getAttribute('href')).toBe(want);
    await inAppCard(page).getByRole('button', { name: 'Copy link' }).click();
    await expect(page.locator('.toast-line1', { hasText: 'Link copied. Paste it into Chrome or Safari.' })).toBeVisible();
    const url = await page.evaluate(() => navigator.clipboard.readText());
    expect(url).toBe(`${baseURL}/#tt=${code}`);

    // Chrome has its own empty storage: the copied link must bring the timetable there.
    const chrome = await browser.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata', userAgent: CHROME_ANDROID });
    const p2 = await chrome.newPage();
    await p2.goto(url);
    await expect(p2.locator('#tt-preview-backdrop')).toContainText('Which lab group are you in?');
    await chrome.close();
  });

  test('staying in Instagram goes on to the question, and the card does not ask again over Today', async ({ page }) => {
    await seed(page);
    await page.goto(`/#tt=${linkCode({ Mon: [LECTURE, LAB_B1, LAB_B2] }, ['B1', 'B2'])}`);
    await review(page).getByRole('button', { name: 'Stay in Instagram' }).click();
    await pickGroup(page, 'B2');
    await addToDesk(page);
    await expect(review(page)).toHaveCount(0);
    await page.clock.runFor(3000);
    await expect(inAppCard(page)).toHaveCount(0);
    expect((await saved(page))[1]).toHaveLength(2);
    // Asked for later (Settings), the card still carries the timetable.
    await page.evaluate(() => (window as any).showInAppBanner());
    await expect(chromeLink(page)).toHaveAttribute('href', /\/#tt=/);
  });

  test('a link opened while the card is already showing updates the card', async ({ page }) => {
    await seed(page, { ...MESSY_FLAGS });
    await page.goto('/');
    await page.clock.runFor(1500);
    await expect(chromeLink(page)).toHaveAttribute('href', /\/#dashboard#Intent;/);
    const code = linkCode({ Tue: [LECTURE] }, []);
    await page.evaluate((c) => { window.location.hash = `tt=${c}`; }, code);
    await expect(review(page)).toBeVisible();
    await expect(page.locator('#inapp-banner a')).toHaveAttribute('href', new RegExp(`/#tt=${code}#Intent;`));
  });

  test('a broken link is not carried along', async ({ page }) => {
    await seed(page, { ...MESSY_FLAGS });
    await page.goto('/#tt=AAAAAAAAAAAAAAAAAAAAAAAA');
    await page.clock.runFor(1500);
    await expect(chromeLink(page)).not.toHaveAttribute('href', /tt=/);
  });
});

test.describe('inside Instagram on an iPhone', () => {
  test.use({ userAgent: INSTAGRAM_IPHONE });
  test('Copy link carries the timetable, with no Chrome button', async ({ page, context, baseURL }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const code = linkCode({ Mon: [LECTURE] }, []);
    await seed(page);
    await page.goto(`/#tt=${code}`);
    await expect(review(page).getByRole('link', { name: 'Open in Chrome' })).toHaveCount(0);
    await review(page).getByRole('button', { name: 'Copy link' }).click();
    await expect.poll(() => page.evaluate(() => navigator.clipboard.readText())).toBe(`${baseURL}/#tt=${code}`);
  });
});

// ── class.html: the page behind the link, for the chat preview (handoff 02, slice D) ──
test('/class.html sends the visitor to the app with the timetable, and Back does not return to it', async ({ page }) => {
  await seed(page);
  await page.goto('/404.html');
  await page.goto(`/class.html#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await expect(review(page)).toContainText('Which lab group are you in?');
  expect(new URL(page.url()).pathname).toBe('/');
  await page.goBack();
  expect(page.url()).toContain('404.html');
});

test('the preview card has its own title, words and picture, and stays out of search', async ({ request }) => {
  const html = await (await request.get('/class.html')).text();
  expect(html).toContain('<meta property="og:title" content="Your class timetable" />');
  expect(html).toContain('content="Tap to see your week. No scanning, no sign-up."');
  expect(html).toContain('<meta name="robots" content="noindex" />');
  const png = await (await request.get('/og-class.png')).body();
  expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  expect(png.length).toBeLessThan(300_000);   // chat apps skip a heavy picture
});

test('offline, /class.html still opens the timetable when the app was opened before', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect.poll(() => page.evaluate(async () => !!(await caches.match('./index.html')))).toBe(true);
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  expect(await page.evaluate(async () => !!(await caches.match('/class.html')))).toBe(false);   // never precached
  await context.setOffline(true);
  await page.goto(`/class.html#tt=${linkCode(WEEK, ['B1', 'B2'])}`);
  await expect(review(page)).toContainText('Which lab group are you in?');
});
