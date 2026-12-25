import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';
import { stubOnlineReader } from './helpers/online-reader';

// Timetable scan review (#539): below 1280 px (phones, tablets, small or zoomed
// laptops) the review is a list grouped by day; tapping a class opens its fields
// in place. From 1280 px it is a table. In both, nothing sideways-scrolls, no
// field cuts its text off, and editing then confirming saves the same timetable.

test.use({ timezoneId: 'Asia/Kolkata' });

const SCAN = [
  { day: 'Mon', time: '09:00', end: '10:00', subject: 'Probability, Statistics and Queuing Theory', code: 'PSQT', room: '304', teacher: 'Prof. Kulkarni', type: 'lecture' },
  { day: 'Mon', time: '11:15', end: '13:15', subject: 'Data Structures Lab', code: 'DSL', room: 'Lab 2', teacher: 'Prof. Joshi', type: 'lab', batches: ['A1'] },
  { day: 'Mon', time: '14:00', end: '15:00', subject: '', type: 'lecture', isUncertain: true },
  { day: 'Tue', time: '10:00', end: '11:00', subject: 'Database Management Systems', code: 'DBMS', room: '210', teacher: 'Dr. Patil', type: 'lecture' },
];

async function openReview(page: Page, viewport: { width: number; height: number }, rows: unknown[] = SCAN, fromScan = false) {
  await page.setViewportSize(viewport);
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
  await page.evaluate(({ rows, fromScan }) => (window as any).showTimetablePreviewModal(rows, { fromScan }), { rows, fromScan });
  return page.locator('#tt-preview-backdrop');
}

// The messy desk already has a timetable, so saving a scan over it asks first (pre-rollout review).
async function confirmReplace(page: Page) {
  const ask = page.locator('#app-confirm-backdrop');
  await expect(ask).toContainText('Replace your saved timetable?');
  await ask.getByRole('button', { name: 'Replace timetable' }).click();
}

const savedTimetable = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable') || '{}'));

for (const width of [320, 360, 390]) {
  test(`At ${width} px every class reads without sideways scrolling`, async ({ page }) => {
    const review = await openReview(page, { width, height: 780 });
    await expect(review.locator('table')).toHaveCount(0);
    await expect(review.locator('.ttp-day')).toHaveText(['Monday', 'Tuesday']);
    await expect(review.locator('details.ttp-row')).toHaveCount(4);

    const overflow = await review.evaluate((el) => {
      const modal = el.querySelector('.modal')!;
      const wide = [...el.querySelectorAll('.ttp-row, .ttp-row input, .ttp-row select, .ttp-actions button')]
        .filter((n) => n.getBoundingClientRect().right > modal.getBoundingClientRect().right + 0.5);
      return { scroll: modal.scrollWidth - modal.clientWidth, wide: wide.length };
    });
    expect(overflow).toEqual({ scroll: 0, wide: 0 });

    // Each row shows its time and its status word in view; long names end in "…".
    for (const [i, status] of [[0, 'Ready'], [1, 'Ready'], [2, 'Check'], [3, 'Ready']] as const) {
      const sum = review.locator(`#preview-row-${i} > .ttp-sum`);
      await sum.scrollIntoViewIfNeeded();
      await expect(sum.locator('.ttp-time')).toBeInViewport({ ratio: 1 });
      await expect(sum.locator('.ttp-meta > span').first()).toBeInViewport({ ratio: 1 });
      await expect(sum.locator('.ttp-meta > span').first()).toHaveText(status);
    }
    // Only the row that needs a check starts open.
    await expect(review.locator('details.ttp-row[open]')).toHaveCount(1);
    await expect(review.locator('#preview-subject-2')).toBeVisible();
  });
}

test('Phone: open a row, fix it, and confirm saves what was typed', async ({ page }) => {
  const review = await openReview(page, { width: 360, height: 780 });
  await review.locator('#preview-subject-2').fill('Operating Systems');
  await review.locator('#preview-subject-2').dispatchEvent('change');
  await expect(review.locator('#preview-row-2 .ttp-subj')).toHaveText('Operating Systems');
  await expect(review.locator('#preview-row-2 .ttp-meta > span').first()).toHaveText('Ready');

  // The full name (after the usual subject clean-up) is in the row's field.
  const name = (await review.locator('#preview-row-0 .ttp-subj').textContent())!;
  await review.locator('#preview-row-0 > .ttp-sum').click();
  await expect(review.locator('#preview-subject-0')).toHaveValue(name);
  await review.locator('#preview-end-0').fill('10:30 AM');
  await review.locator('#preview-end-0').dispatchEvent('change');
  await expect(review.locator('#preview-row-0 .ttp-end')).toHaveText('10:30 AM');

  await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
  await confirmReplace(page);
  await expect(review).toBeHidden();
  const tt = await savedTimetable(page);
  expect(tt[1].map((c: any) => [c.time, c.end, c.subject])).toEqual([
    ['09:00', '10:30', name],
    ['11:15', '13:15', 'Data Structures Lab'],
    ['14:00', '15:00', 'Operating Systems'],
  ]);
  expect(tt[2][0]).toMatchObject({ code: 'DBMS', room: '210', teacher: 'Dr. Patil' });
});

test('Phone: a problem in a closed row opens that row and points at the field', async ({ page }) => {
  const review = await openReview(page, { width: 390, height: 780 });
  await review.locator('#preview-subject-2').fill('Operating Systems');
  await review.locator('#preview-subject-2').dispatchEvent('change');
  await page.evaluate(() => (window as any).updatePreviewEntry(3, 'end', '9:00 AM'));
  await expect(review.locator('#preview-row-3')).not.toHaveAttribute('open', '');
  await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
  await expect(review).toBeVisible();
  await expect(review.locator('#preview-row-3')).toHaveAttribute('open', '');
  await expect(review.getByText(/the end time must be after the start time/)).toBeVisible();
  await expect(review.locator('#preview-end-3')).toBeFocused();
});

test('Keyboard open (short screen): the open field and Confirm are both in view', async ({ page, browserName }) => {
  // A real iPhone scrolls the tapped field above its keyboard by itself; a script's focus() does not.
  test.skip(browserName === 'webkit', 'needs a real iPhone keyboard');
  // About what is left above a phone keyboard.
  const review = await openReview(page, { width: 390, height: 420 });
  const field = review.locator('#preview-subject-2');
  await field.focus();
  await field.fill('Operating Systems');
  await expect(field).toBeInViewport();
  const confirm = review.getByRole('button', { name: /Confirm & Save Schedule/ });
  await expect(confirm).toBeInViewport({ ratio: 1 });
  await field.dispatchEvent('change');
  await confirm.click();
  await confirmReplace(page);
  await expect(review).toBeHidden();
  expect((await savedTimetable(page))[1].some((c: any) => c.subject === 'Operating Systems')).toBe(true);
});

test('200% zoom on a laptop uses the list, and editing then confirming works', async ({ page }) => {
  // 1280 px at 200% zoom leaves 640 CSS px.
  const review = await openReview(page, { width: 640, height: 450 });
  await expect(review.locator('table')).toHaveCount(0);
  const field = review.locator('#preview-subject-2');
  await field.fill('Operating Systems');
  await field.dispatchEvent('change');
  await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
  await confirmReplace(page);
  await expect(review).toBeHidden();
  expect((await savedTimetable(page))[1].some((c: any) => c.subject === 'Operating Systems')).toBe(true);
});

// Text that doesn't fit its field: inputs by scroll width, selects by the chosen option's width.
const clippedFields = (page: Page) => page.evaluate(() => {
  const ctx = document.createElement('canvas').getContext('2d')!;
  return [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('#tt-preview-backdrop input, #tt-preview-backdrop select')]
    .filter((el) => {
      if (!el.checkVisibility()) return false;
      if (el instanceof HTMLSelectElement) {
        const cs = getComputedStyle(el);
        ctx.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        return ctx.measureText(el.options[el.selectedIndex].text).width > el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) + 0.5;
      }
      return el.scrollWidth > el.clientWidth + 1;
    })
    .map((el) => `${el.getAttribute('aria-label') || el.id}: ${el.value}`);
});

for (const width of [700, 1024, 1279]) {
  test(`At ${width} px (tablet, small or zoomed laptop) the list is used and nothing is cut off`, async ({ page }) => {
    const review = await openReview(page, { width, height: 800 });
    await expect(review.locator('table')).toHaveCount(0);
    await expect(review.locator('details.ttp-row')).toHaveCount(4);
    expect(await review.evaluate((el) => { const m = el.querySelector('.modal')!; return m.scrollWidth - m.clientWidth; })).toBe(0);
    expect(await clippedFields(page)).toEqual([]);
  });
}

for (const width of [1280, 1440, 1920]) {
  test(`At ${width} px the table fits: no sideways scrolling and no field cuts its text off`, async ({ page }) => {
    const review = await openReview(page, { width, height: 900 });
    await expect(review.locator('table.preview-table tbody tr')).toHaveCount(4);
    await expect(review.locator('details.ttp-row')).toHaveCount(0);
    expect(await review.evaluate((el) => { const box = el.querySelector('.preview-table')!.parentElement!; return box.scrollWidth - box.clientWidth; })).toBe(0);
    expect(await clippedFields(page)).toEqual([]);
  });
}

test('Laptop table: editing a row and confirming saves it', async ({ page }) => {
  const review = await openReview(page, { width: 1366, height: 900 });
  await review.locator('#preview-subject-2').fill('Operating Systems');
  await review.locator('#preview-subject-2').dispatchEvent('change');
  await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
  await confirmReplace(page);
  await expect(review).toBeHidden();
  expect((await savedTimetable(page))[1].some((c: any) => c.subject === 'Operating Systems' && c.time === '14:00')).toBe(true);
});

// Pre-rollout review (11 Dec 2026): a scan of the six-row demo timetable (no
// break row on the image) came back with three Recess rows; the Friday one
// sits inside the Friday lecture, yet the review said "Nothing flagged".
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

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`At ${viewport.width} px a break inside a class is flagged and Save waits until it is fixed`, async ({ page }) => {
    const review = await openReview(page, viewport, DEMO_SCAN);
    await expect(review).not.toContainText('Nothing flagged');
    await expect(review).toContainText('1 row needs a check');
    const before = JSON.stringify(await savedTimetable(page));

    await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
    await expect(page.getByText('Friday, 10:00 AM: this Recess is inside a class. Remove it or change its time.')).toBeVisible();
    expect(JSON.stringify(await savedTimetable(page))).toBe(before);   // nothing saved

    // Only the Friday break is flagged: Monday's breaks sit between classes, and B1/B2 labs at the same time are fine.
    const idx = DEMO_SCAN.length - 1;
    await page.evaluate((i) => (window as any).removePreviewEntry(i), idx);
    await expect(review).toContainText('Nothing flagged');
    await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
    await confirmReplace(page);
    await expect(review).toBeHidden();
    const tt = await savedTimetable(page);
    expect(tt[5].map((c: any) => `${c.time} ${c.subject}`)).toEqual(['09:30 Computer Networks']);
    expect(tt[1].filter((c: any) => c.type === 'off').map((c: any) => c.time)).toEqual(['10:00', '11:15']);
    expect(tt[1].filter((c: any) => c.type === 'lab').map((c: any) => c.room).sort()).toEqual(['Lab 1', 'Lab 2']);
  });
}

const mixed = 'Int to Web Prg AI W5067 BS ED WS BKM Int AI ML W504 Lab';
for (const width of [320, 1280]) {
  test(`Photo review at ${width}: accept or edit a possible merge without saving`, async ({ page }) => {
    const rows = [
      { ...SCAN[0], subject: mixed },
      { ...SCAN[1], subject: 'ED AI WS MAM ED B212A RDM Statistics A1043 Lab', batches: [] },
      { ...SCAN[3], subject: 'Statistics W101' },
    ];
    const review = await openReview(page, { width, height: 820 }, rows, true);
    const before = await savedTimetable(page);
    const first = review.locator('#preview-row-0');
    const second = review.locator('#preview-row-1');
    await expect(review).toContainText('2 rows need a check');
    await expect(review.locator('#preview-row-2')).toContainText('Ready');
    if (width < 1280) {
      await expect(review.locator('details[open]')).toHaveCount(0);
      await first.locator('summary').click();
    }
    const name = first.locator('#preview-subject-0');
    const value = await name.inputValue();
    await expect(name).toHaveAccessibleDescription(/Names may be joined/);
    await first.getByRole('button', { name: /^Name looks right/ }).press('Enter');
    await expect(first).toContainText('Ready');
    await expect(name).toHaveValue(value);
    await expect(review).toContainText('1 row needs a check');
    if (width < 1280) await second.locator('summary').click();
    const field = second.locator('#preview-subject-1');
    await field.fill('Statistics');
    await field.press('Tab');
    await expect(second).toContainText('Ready');
    await expect(review).toContainText('Nothing flagged');
    await expect(review.locator('.ttp-check')).toHaveCount(0);
    await review.locator('#tt-preview-batch-select').selectOption('A1');
    await expect(review.locator('#preview-subject-1')).toHaveValue('Statistics');
    await expect(review).toContainText('Nothing flagged');
    expect(await savedTimetable(page)).toEqual(before);
  });
}

for (const width of [360, 1280]) {
  test(`Photo review at ${width}: name confirmation follows time and day edits`, async ({ page }) => {
    const review = await openReview(page, { width, height: 820 }, [
      { ...SCAN[0], subject: mixed, end: '15:00' },
    ], true);
    const row = review.locator('#preview-row-0');
    if (width === 360) await row.locator('summary').click();
    const confirm = row.getByRole('button', { name: /^Name looks right/ });
    const start = row.locator('#preview-time-0');
    await expect(confirm).toHaveAccessibleName('Name looks right, Monday 9:00 AM');
    await start.fill('10:30 AM');
    await start.press('Tab');
    await expect(confirm).toHaveAccessibleName('Name looks right, Monday 10:30 AM');
    if (width === 1280) {
      await row.getByLabel('Day', { exact: true }).selectOption('Wed');
      await expect(confirm).toHaveAccessibleName('Name looks right, Wednesday 10:30 AM');
      await start.fill('2:00 PM');
      await start.press('Tab');
      await expect(confirm).toHaveAccessibleName('Name looks right, Wednesday 2:00 PM');
    }
  });

  test(`Photo review at ${width}: hyphenated rooms flag joined names before cleanup`, async ({ page }) => {
    const review = await openReview(page, { width, height: 820 }, [
      { ...SCAN[0], subject: 'DBMS Lab A-101 then CN Lab B-202' },
      { ...SCAN[1], subject: 'DBMS A-101 CN B-202', batches: [] },
    ], true);
    for (const [i, time] of ['9:00 AM', '11:15 AM'].entries()) {
      const row = review.locator(`#preview-row-${i}`);
      await expect(row.getByText('Check', { exact: true })).toBeVisible();
      if (width === 360) await row.locator('summary').click();
      await expect(row.getByText(/Names may be joined/)).toBeVisible();
      await expect(row.getByRole('button', { name: `Name looks right, Monday ${time}`, exact: true })).toBeVisible();
    }
  });
}

for (const width of [360, 1280]) {
  test(`Photo review at ${width}: "Name looks right" confirms the name only, never a scan doubt about the time`, async ({ page }) => {
    const review = await openReview(page, { width, height: 820 }, [
      { ...SCAN[0], isUncertain: true },
      { ...SCAN[1], subject: 'DBMS A101 then CN B202', batches: [], isUncertain: true },
      { ...SCAN[3], subject: mixed },
    ], true);
    const [timeDoubt, both, nameOnly] = [0, 1, 2].map(i => review.locator(`#preview-row-${i}`));
    await expect(review).toContainText('3 rows need a check');
    if (width < 1280) for (const r of [timeDoubt, both, nameOnly]) if (!(await r.evaluate((e: any) => e.open))) await r.locator('summary').click();
    // A doubt that is not about the name has no one-tap confirm, as before.
    await expect(timeDoubt.getByRole('button', { name: /^Name looks right/ })).toHaveCount(0);
    await expect(timeDoubt.locator('#preview-subject-0')).not.toHaveAttribute('aria-describedby', /.+/);
    // Joined names plus a scan doubt: confirming the name keeps the row flagged.
    await both.getByRole('button', { name: /^Name looks right/ }).press('Enter');
    await expect(both.getByRole('button', { name: /^Name looks right/ })).toHaveCount(0);
    await expect(both.getByText('Check', { exact: true })).toBeVisible();
    await expect(review).toContainText('3 rows need a check');
    // A name-only doubt clears.
    await nameOnly.getByRole('button', { name: /^Name looks right/ }).press('Enter');
    await expect(nameOnly).toContainText('Ready');
    await expect(review).toContainText('2 rows need a check');
    // Typing a name still settles the row, as before.
    const field = timeDoubt.locator('#preview-subject-0');
    await field.fill('Probability and Statistics');
    await field.press('Tab');
    await expect(timeDoubt).toContainText('Ready');
    await expect(review).toContainText('1 row needs a check');
  });

  test(`Photo review at ${width}: joined names from the on-phone grid reader are flagged, and the cell text is never saved`, async ({ page }) => {
    // Exactly what reconstructTimetable2DGrid returns for that cell: the first room is
    // already in the room field. tests/verify_scan_joined_names.mjs pins this output.
    const review = await openReview(page, { width, height: 820 }, [{
      day: 'Mon', time: '09:00', end: '10:00', subject: 'DBMS then CN B-202 Lab', code: '', room: 'A-101',
      teacher: '', type: 'lab', batches: [], isUncertain: false, subjectInferred: false,
      scanText: 'DBMS Lab A-101 then CN Lab B-202',
    }], true);
    const row = review.locator('#preview-row-0');
    await expect(row.getByText('Check', { exact: true })).toBeVisible();
    if (width < 1280) await row.locator('summary').click();
    await expect(row.getByText(/Names may be joined/)).toBeVisible();
    await row.getByRole('button', { name: /^Name looks right/ }).press('Enter');
    await review.getByRole('button', { name: /Confirm & Save/ }).click();
    await confirmReplace(page);
    await expect(review).toHaveCount(0);
    const saved = await page.evaluate(() => localStorage.getItem('cos_custom_timetable') || '');
    expect(saved).toContain('DBMS');
    expect(saved).not.toContain('scanText');
  });
}

test('A room list, a repeated room and a long subject alone are not merged names', async ({ page }) => {
  const review = await openReview(page, { width: 360, height: 780 }, [
    SCAN[0], { ...SCAN[1], subject: 'Data Structures B212 W504' },
    { ...SCAN[3], subject: 'Networks B212 Lab B212' },
  ], true);
  await expect(review.locator('.ttp-ok')).toHaveCount(3);
});

test('The photo picker leads recovery for an empty local read, while a temporary failure offers retry first', async ({ page }) => {
  await page.goto('/');
  const error = page.locator('#tt-upload-error-backdrop');
  for (const preferNewPhoto of [true, false]) {
    await page.evaluate(prefer => (window as any).showTimetableUploadErrorModal('No classes', 'data', 'image/png', prefer), preferNewPhoto);
    const action = error.getByRole('button').first();
    await expect(action).toHaveText(preferNewPhoto ? 'Use a different photo' : 'Try this photo again');
    await expect(action).toHaveClass(/btn-primary/);
    await expect(error.getByRole('button', { name: 'Type it in instead' })).toBeVisible();
  }
});

for (const width of [360, 1280]) {
  test(`Photo review at ${width}: an unreadable scanned time is shown as text, never run`, async ({ page }) => {
    // An online scan keeps a time it cannot read as-is (sanitizeAiScheduleRows).
    const bad = '9"><img src=x onerror="window.__ran=1">';
    const review = await openReview(page, { width, height: 820 }, [
      { ...SCAN[0], time: bad, end: `${bad}x` }, SCAN[3],
    ], true);
    const row = review.locator('#preview-row-0');
    if (width < 1280) await row.locator('summary').click();
    await expect(row.locator('#preview-time-0')).toHaveValue(bad);
    await expect(row.locator('#preview-end-0')).toHaveValue(`${bad}x`);
    await expect(review.locator('img')).toHaveCount(0);
    // A redraw (the batch filter's) draws the same values again.
    await page.evaluate(() => (window as any).onTimetablePreviewBatchChange('all'));
    await expect(review.locator('#preview-time-0')).toHaveValue(bad);
    await expect(review.locator('img')).toHaveCount(0);
    expect(await page.evaluate(() => (window as any).__ran)).toBeUndefined();
  });
}

// Release review (17 Dec 2026): a break the scan itself was unsure of, outside
// any class, was shown as "Nothing flagged". The scan's doubt must stay visible.
for (const viewport of [{ width: 360, height: 800 }, { width: 1280, height: 900 }]) {
  test(`At ${viewport.width} px a break the scan was unsure of asks for a check`, async ({ page }) => {
    const rows = [...DEMO_SCAN.slice(0, 6), { ...DEMO_SCAN[6], isUncertain: true }];
    const review = await openReview(page, viewport, rows);
    await expect(review).not.toContainText('Nothing flagged');
    await expect(review).toContainText('1 row needs a check');
    await expect(review.locator('#preview-row-6')).toContainText('Check');

    // Editing the break's name settles it, as for a class; saving is unchanged.
    const name = review.locator('#preview-subject-6');
    await name.fill('Lunch');
    await name.press('Tab');
    await expect(review).toContainText('Nothing flagged');
    await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
    await confirmReplace(page);
    await expect(review).toBeHidden();
    expect((await savedTimetable(page))[1].filter((c: any) => c.type === 'off').map((c: any) => c.time)).toEqual(['10:00']);
  });
}

// A weak photo read on the phone (2026-12-26): neither of its reads was good, so
// every row says Check, breaks too. The student can still save what is right.
for (const viewport of [{ width: 360, height: 800 }, { width: 1280, height: 900 }]) {
  test(`At ${viewport.width} px a scan with a check on every row says so, and can still be saved`, async ({ page }) => {
    const rows = DEMO_SCAN.slice(0, 7).map(r => ({ ...r, isUncertain: true }));   // six classes and a break
    const review = await openReview(page, viewport, rows);
    await expect(review).toContainText(`${rows.length} rows need a check`);
    for (let i = 0; i < rows.length; i++) await expect(review.locator(`#preview-row-${i}`)).toContainText('Check');
    await expect(review).not.toContainText('Ready');
    await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
    await confirmReplace(page);
    await expect(review).toBeHidden();
    const saved = Object.values(await savedTimetable(page)).flat();
    expect(saved).toHaveLength(rows.length);
  });
}

// Spec review (PR #661): the break doubt never leaks into class rows.
test('A doubtful class switched to Off and back still asks for a check', async ({ page }) => {
  const review = await openReview(page, { width: 1280, height: 900 }, SCAN);
  await expect(review).toContainText('1 row needs a check');
  await page.evaluate(() => (window as any).updatePreviewEntry(2, 'type', 'off'));
  await page.evaluate(() => (window as any).updatePreviewEntry(2, 'type', 'lecture'));
  await expect(review).toContainText('1 row needs a check');
});

// Two different classes at one time (2026-12-25): a wrong read put two subjects
// in the same hour and the review said "Nothing flagged". Both now ask for a
// check. It is only a mark: nothing is removed and Save still works.
const CLASH_SCAN = [
  { day: 'Mon', time: '10:00', end: '11:00', subject: 'Computer Networks', type: 'lecture' },
  { day: 'Mon', time: '10:00', end: '11:00', subject: 'Probability and Statistics', type: 'lecture' },
  { day: 'Tue', time: '10:00', end: '12:00', subject: 'Computer Networks Lab (B1)', type: 'lab' },
  { day: 'Tue', time: '10:00', end: '12:00', subject: 'Database Management Systems Lab (B2)', type: 'lab' },
];

// A whole scan with Read online: the phone reads nothing, the (faked) online reader answers.
async function scanOnline(page: Page, viewport: { width: number; height: number }, schedule: unknown[]) {
  await stubOnlineReader(page, { schedule });
  await page.setViewportSize(viewport);
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS, cos_photo_reading: 'online' });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).triggerTimetableImport === 'function');
  await page.evaluate(() => {
    (window as any).Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: '', words: [] } }) }) };
  });
  const chooser = page.waitForEvent('filechooser');
  await page.evaluate(() => (window as any).triggerTimetableImport());
  await (await chooser).setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await page.locator('#scan-photo-anyway-btn').click();   // the 1x1 photo is too small for the photo check
  const review = page.locator('#tt-preview-backdrop');
  await expect(review).toBeVisible({ timeout: 20_000 });
  // Rows can come back in any order, so find each by its subject.
  const row = async (name: string) => {
    const at = await review.locator('input[id^="preview-subject-"]').evaluateAll((els, n) => els.findIndex((e) => (e as HTMLInputElement).value === n), name);
    const id = await review.locator('input[id^="preview-subject-"]').nth(at).getAttribute('id');
    return Number(id!.replace('preview-subject-', ''));
  };
  return { review, row };
}

for (const viewport of [{ width: 1280, height: 900 }, { width: 390, height: 844 }]) {
  test(`At ${viewport.width} px two classes at the same time both ask for a check until one is moved`, async ({ page }) => {
    const { review, row } = await scanOnline(page, viewport, CLASH_SCAN);
    await expect(review).toContainText('2 rows need a check');   // Monday's pair, not Tuesday's B1 and B2 labs
    const cn = await row('Computer Networks'), ps = await row('Probability and Statistics');
    const status = (i: number) => review.locator(viewport.width < 1280 ? `#preview-row-${i} .ttp-meta > span:first-child` : `#preview-row-${i} .ttp-status`);
    await expect(status(cn)).toHaveText('Check');
    await expect(status(ps)).toHaveText('Check');

    // Moving one to another day clears both (and the day field redraws them in both layouts).
    if (viewport.width < 1280) await review.locator(`#preview-row-${ps} > .ttp-sum`).click();
    await review.locator(`#preview-row-${ps} select`).first().selectOption('Wed');
    await expect(review).toContainText('Nothing flagged');
    await expect(status(cn)).toHaveText(/Ready/);
    await expect(status(ps)).toHaveText(/Ready/);
  });

  test(`At ${viewport.width} px two classes at the same time can still be saved`, async ({ page }) => {
    const { review } = await scanOnline(page, viewport, CLASH_SCAN);
    await expect(review).toContainText('2 rows need a check');
    await review.getByRole('button', { name: /Confirm & Save Schedule/ }).click();
    await confirmReplace(page);
    await expect(review).toBeHidden();
    const tt = await savedTimetable(page);
    expect(tt[1].map((c: any) => `${c.time} ${c.subject}`).sort()).toEqual(['10:00 Computer Networks', '10:00 Probability and Statistics']);
    expect(tt[2]).toHaveLength(2);
  });
}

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
      const review = await openReview(page, viewport, LAB_GROUPS, true);
      const pick = review.locator('#tt-preview-batch-select');
      await expect(pick.locator('option[value="G1"], option[value="G2"]')).toHaveCount(2);
      await pick.selectOption(group);
      await expect(review.getByText('Check', { exact: true })).toHaveCount(0);   // labs at the same time for two groups are no clash
      await review.locator('.btn-primary[onclick^="confirmSaveExtractedTimetable"]').click();
      await confirmReplace(page);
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
