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

// A toast shown as the sheet opens ("Timetable cleared") steps aside from
// the sheet's title as well as its main button (8 Dec QA), and a small
// phone gets one scroll area (the list), not a sheet that scrolls too.
for (const vp of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
  test(`the "Timetable cleared" toast covers neither the title nor Hide selected (${vp.width}px)`, async ({ page }) => {
    await page.setViewportSize(vp);
    await open(page);
    const res = await page.evaluate(() => {
      const bd = document.getElementById('stale-subjects-backdrop')!;
      const modal = bd.querySelector('.modal') as HTMLElement;
      const hit = (a: DOMRect, b: DOMRect) => a.bottom > b.top && a.top < b.bottom && a.left < b.right && b.left < a.right;
      const keep = [bd.querySelector('.modal-title')!, bd.querySelector('.btn-primary')!].map((e) => e.getBoundingClientRect());
      const toasts = [...document.querySelectorAll('#toast-container .toast')].filter((t) => !t.classList.contains('celebrate-card'));
      return {
        toasts: toasts.length,
        covered: toasts.some((t) => keep.some((k) => hit(t.getBoundingClientRect(), k))),
        sheetScrolls: modal.scrollHeight > modal.clientHeight + 1,
      };
    });
    expect(res.toasts).toBeGreaterThan(0);
    expect(res.covered).toBe(false);
    expect(res.sheetScrolls).toBe(false);
  });
}
