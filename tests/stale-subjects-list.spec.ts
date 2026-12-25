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

// The countdown card shares the toasts' stack. With a message as well, the
// stack is too tall for either edge, so the card waits for the message to go.
for (const order of ['card first', 'message first']) {
  test(`a countdown card and a message never stack onto the sheet's title (${order})`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.clock.runFor(10000);   // whatever the path itself showed is gone
    await expect(page.locator('#toast-container .toast')).toHaveCount(0);
    await page.evaluate((first) => {
      const w = window as any;
      const card = () => w.showCelebration('', '7 days to End-Sem', 'Final stretch. You can do this.', () => true);
      const note = () => w.showToast('Timetable cleared', 'done');
      if (first) { card(); note(); } else { note(); card(); }
    }, order === 'card first');
    await page.clock.runFor(300);
    const covered = () => page.evaluate(() => {
      const bd = document.getElementById('stale-subjects-backdrop')!;
      const keep = [bd.querySelector('.modal-title')!, bd.querySelector('.btn-primary')!].map((e) => e.getBoundingClientRect());
      return [...document.querySelectorAll('#toast-container .toast')].some((t) => {
        const a = t.getBoundingClientRect();
        return keep.some((b) => a.bottom > b.top && a.top < b.bottom && a.left < b.right && b.left < a.right);
      });
    });
    expect(await covered()).toBe(false);
    await expect(page.locator('#toast-container .toast:not(.celebrate-card)')).toContainText('Timetable cleared');
    // The card is not lost: it returns once the message has gone, without being read out again.
    await page.evaluate(() => { document.getElementById('cd-announce')!.textContent = ''; });
    await expect(async () => {
      await page.clock.runFor(500);
      await expect(page.locator('#toast-container .celebrate-card')).toHaveCount(1, { timeout: 100 });
    }).toPass();
    await page.clock.runFor(300);
    expect(await covered()).toBe(false);
    expect(await page.evaluate(() => document.getElementById('cd-announce')!.textContent)).not.toContain('End-Sem');
  });
}

// A card that left the sheet is checked again before it returns.
test('a held card that is no longer true, or was tapped away, does not come back', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.clock.runFor(10000);
  await expect(page.locator('#toast-container .toast')).toHaveCount(0);
  await page.evaluate(() => {
    const w = window as any;
    w.__true = true;
    w.showCelebration('', 'Back on track', 'You’re at 80%.', () => w.__true);
    w.showToast('Timetable cleared', 'done');
    w.__true = false;
  });
  await expect(page.locator('#toast-container .celebrate-card')).toHaveCount(0);
  await page.clock.runFor(15000);
  await expect(page.locator('#toast-container .toast')).toHaveCount(0);
  await page.evaluate(() => (window as any).showCelebration('', 'All caught up', 'Every task is done.'));
  await page.clock.runFor(300);
  await page.locator('#toast-container .celebrate-card').click();
  await page.evaluate(() => (window as any).showToast('Timetable cleared', 'done'));
  await page.clock.runFor(15000);
  await expect(page.locator('#toast-container .toast')).toHaveCount(0);
});

// A held "All caught up" returns only while every task is still done.
for (const still of [true, false]) {
  test(`a held "All caught up" ${still ? 'returns while every task is done' : 'does not return once a task is pending again'}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page);
    await page.clock.runFor(10000);
    await expect(page.locator('#toast-container .toast')).toHaveCount(0);
    await page.evaluate(() => {
      const w = window as any;
      const mk = (id: string) => ({ id, subject: 'DBMS', code: '', title: id, description: '', taskType: 'assignment', noDeadline: false, dueDate: '2026-11-30', priority: 'medium', status: 'pending', marks: 0, isCustom: true });
      w.state.customTasks = [mk('t1'), mk('t2')];
      w.state.assignments = [];
      w.__drawn = 0;
      new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach((n) => {
        if ((n as HTMLElement).classList?.contains('celebrate-card')) w.__drawn++;
      }))).observe(document.getElementById('toast-container')!, { childList: true });
      w.toggleAssignment('t1');
      w.showToast('Saved', 'note');   // not an answer to a tap on a task, so it stays up
      w.toggleAssignment('t2');   // the last one: the card, too tall beside that message
      w.__heldAtOnce = !document.querySelector('#toast-container .celebrate-card');
    });
    expect(await page.evaluate(() => (window as any).__heldAtOnce)).toBe(true);
    const card = page.locator('#toast-container .celebrate-card');
    await expect(card).toHaveCount(0);
    // Counted in the same step as the untick: until then every task is done, so the card may
    // still try to come back (each time an older message finishes fading).
    const drawnBefore = await page.evaluate((keep) => {
      const w = window as any, n = w.__drawn;
      if (!keep) w.toggleAssignment('t1');
      return n;
    }, still);
    // A message leaving is what brings a held card back; its fade runs on real time.
    for (let i = 0; i < 60; i++) {
      await page.clock.runFor(500);
      await page.waitForTimeout(30);
    }
    expect(await page.evaluate((n) => (window as any).__drawn > n, drawnBefore)).toBe(still);
  });
}

// A countdown card already waiting must not take the place of the one just earned.
test('the last task shows "All caught up" while a countdown card waits', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await page.clock.runFor(10000);
  await expect(page.locator('#toast-container .toast')).toHaveCount(0);
  const cards = await page.evaluate(() => {
    const w = window as any;
    const mk = (id: string) => ({ id, subject: 'DBMS', code: '', title: id, description: '', taskType: 'assignment', noDeadline: false, dueDate: '2026-11-30', priority: 'medium', status: 'pending', marks: 0, isCustom: true });
    w.state.customTasks = [mk('t1'), mk('t2')];
    w.state.assignments = [];
    const shown = () => [...document.querySelectorAll('#toast-container .celebrate-card strong')].map((e) => e.textContent);
    w.toggleAssignment('t1');
    w.showCelebration('', '7 days to End-Sem', 'Final stretch. You can do this.', () => true);   // held: t1's message is up
    const before = shown();
    w.toggleAssignment('t2');
    return { before, after: shown() };
  });
  expect(cards).toEqual({ before: [], after: ['All caught up'] });
});
