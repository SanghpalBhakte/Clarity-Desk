import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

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

async function openReview(page: Page, viewport: { width: number; height: number }) {
  await page.setViewportSize(viewport);
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetablePreviewModal === 'function');
  await page.evaluate((s) => (window as any).showTimetablePreviewModal(s), SCAN);
  return page.locator('#tt-preview-backdrop');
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

test('Keyboard open (short screen): the open field and Confirm are both in view', async ({ page }) => {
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
  await expect(review).toBeHidden();
  expect((await savedTimetable(page))[1].some((c: any) => c.subject === 'Operating Systems' && c.time === '14:00')).toBe(true);
});
