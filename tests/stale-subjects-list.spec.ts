import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// "From your old timetable" (8 Dec QA): with more old subjects than the
// list's height, the scrolling list squeezed each row below its text, so
// names and "has attendance · 2 vault files kept" spilled onto the next row.
// Every row keeps its full height, nothing overlaps, and the list scrolls.

async function open(page: Page) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).resetTimetableToDefault === 'function');
  // The student's path: Clear timetable, then confirm.
  await page.evaluate(() => (window as any).resetTimetableToDefault());
  await page.locator('[data-act="yes"]').click();
  await expect(page.locator('#stale-subjects-backdrop .stale-subject-row').first()).toBeVisible();
}

async function rowsFit(page: Page) {
  return page.evaluate(() => {
    const list = document.querySelector('#stale-subjects-backdrop .stale-subject-list') as HTMLElement;
    const rows = [...list.querySelectorAll('.stale-subject-row')] as HTMLElement[];
    const problems: string[] = [];
    rows.forEach((r, i) => {
      const box = r.getBoundingClientRect();
      // Children stay inside their row.
      [...r.children].forEach((c) => {
        const b = c.getBoundingClientRect();
        if (b.top < box.top - 0.5 || b.bottom > box.bottom + 0.5) problems.push(`row ${i} child spills`);
      });
      const next = rows[i + 1];
      if (next && next.getBoundingClientRect().top < box.bottom - 0.5) problems.push(`row ${i} overlaps row ${i + 1}`);
    });
    return { problems, scrolls: list.scrollHeight > list.clientHeight };
  });
}

for (const vp of [{ name: 'phone', width: 390, height: 844 }, { name: 'laptop', width: 1280, height: 800 }]) {
  test(`old-timetable rows keep their height and do not overlap (${vp.name})`, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await open(page);
    const { problems, scrolls } = await rowsFit(page);
    expect(problems).toEqual([]);
    expect(scrolls).toBe(true);
    // The last row can be scrolled into view and ticked.
    const last = page.locator('#stale-subjects-backdrop .stale-subject-row input').last();
    await last.scrollIntoViewIfNeeded();
    await last.check();
    await expect(last).toBeChecked();
  });
}

test('the close button sits at the top of the header, not beside the wrapped intro', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await open(page);
  const title = await page.locator('#stale-subjects-backdrop .modal-title').boundingBox();
  const close = await page.locator('#stale-subjects-backdrop .modal-close').boundingBox();
  expect(close!.y).toBeLessThan(title!.y + title!.height);
});
