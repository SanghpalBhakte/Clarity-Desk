import { test, expect, type Page } from '@playwright/test';
// @ts-ignore -- plain .mjs data shared with the board tools
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// Earlier weeks (Subject page): a link under "This week" opens a sheet with this subject's
// Marked classes before this week, newest first, a count per week and only the exceptions named.
// Reads only. The messy desk's "now" is Tuesday 24 Nov 2026, so this week starts Mon 23 Nov.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, timezoneId: 'Asia/Kolkata' });

const DS_MARKS = {
  '2026-11-10': { CS301_0900: 'attended' },
  '2026-11-11': { CS301_0900: 'attended' },
  '2026-11-12': { CS301_0900: 'cancelled' },
  '2026-11-13': { CS301_0900: 'attended' },
  '2026-11-17': { CS301_0900: 'attended' },
  '2026-11-18': { CS301_0900: 'skipped' },
  '2026-11-19': { CS301_0900: 'attended' },
  '2026-11-20': { CS301_0900: 'od_pending' },
  '2026-11-24': { CS301_0900: 'attended' }   // this week: the strip's job, not listed
};

async function open(page: Page, over: Record<string, unknown> = {}) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  const desk = { ...MESSY_FLAGS, ...MESSY_DESK, cos_attendance: JSON.stringify(DS_MARKS) } as Record<string, string>;
  for (const [k, v] of Object.entries(over)) desk[k] = JSON.stringify(v);
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, desk);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).openSubjectHub === 'function');
}
const hub = async (page: Page, name: string) => {
  await page.evaluate((n) => (window as any).openSubjectHub(n), name);
  await expect(page.locator('#page-subjects .hub-title')).toHaveText(name);
};
const sheet = (page: Page) => page.locator('#c2-sheet');
const weeks = (page: Page) => sheet(page).locator('.ew-week');

test('the link opens past weeks, newest first, with a count and only the exceptions named', async ({ page }) => {
  await open(page);
  await hub(page, 'Data Structures');
  await page.locator('#page-subjects .hub-weeks-link').click();
  await expect(sheet(page)).toHaveAttribute('aria-hidden', 'false');
  await expect(sheet(page).locator('#c2-sheet-title')).toContainText('earlier weeks');
  await expect(weeks(page)).toHaveCount(2);
  // 16–21 Nov: present, missed, present, OD waiting -> 2 of 4.
  await expect(weeks(page).nth(0).locator('.ew-top')).toHaveText(/16–21 Nov\s*2 of 4/);
  await expect(weeks(page).nth(0).locator('.ew-ex')).toHaveText(['Missed Wed 18, 9:00 AM', 'OD waiting Fri 20, 9:00 AM']);
  // Only "Missed" carries the thread colour.
  await expect(weeks(page).nth(0).locator('.ew-ex b')).toHaveText(['Missed']);
  // 9–14 Nov: a cancelled class is neither counted nor named -> 3 of 3, nothing listed.
  await expect(weeks(page).nth(1).locator('.ew-top')).toHaveText(/9–14 Nov\s*3 of 3/);
  await expect(weeks(page).nth(1).locator('.ew-ex')).toHaveCount(0);
  // A good class is never listed, and this week (24 Nov) is left to the strip.
  await expect(sheet(page)).not.toContainText('Tue 10');
  await expect(sheet(page)).not.toContainText('24');
});

test('reads only: opening and closing the sheet writes nothing', async ({ page }) => {
  // The first-visit tip and the delayed seven-day exam card both write their own flags.
  // Seed them as seen so the full storage comparison measures only the sheet.
  await open(page, {
    fabHintDismissed: true,
    cos_notified_history: { ...JSON.parse(MESSY_FLAGS.cos_notified_history), 'card_countdown_7_2026-12-01': true },
  });
  await hub(page, 'Data Structures');
  const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
  await page.locator('#page-subjects .hub-weeks-link').click();
  await expect(weeks(page)).toHaveCount(2);
  // Only Close is a button here, so focus moves to it: the dialog is announced and keyboard focus is trapped.
  await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused();
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toHaveAttribute('aria-hidden', 'true');
  await expect(page.locator('#page-subjects .hub-weeks-link')).toBeFocused();
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()))).toBe(before);
});

test('no earlier marks, no link', async ({ page }) => {
  await open(page);
  await hub(page, 'Engineering Mathematics III');
  await expect(page.locator('#page-subjects .hub-weeks-link')).toHaveCount(0);
});

test('classes already in the ERP figures are left out, with one line saying so', async ({ page }) => {
  const baseline = JSON.parse(MESSY_DESK.cos_attendance_baseline);
  baseline.CS301 = { ...baseline.CS301, figuresUpTo: '2026-11-15' };
  await open(page, { cos_attendance_baseline: baseline });
  await hub(page, 'Data Structures');
  await page.locator('#page-subjects .hub-weeks-link').click();
  await expect(weeks(page)).toHaveCount(1);
  await expect(weeks(page).first().locator('.ew-top')).toHaveText(/16–21 Nov/);
  await expect(sheet(page).locator('.ew-foot')).toHaveText("Classes up to 15 Nov are already in your ERP figures, so they aren't listed.");
});

// The DBMS lab shares the Database Management Systems page (the lab is merged into its theory card).
test('a lab is counted on its own and its classes say "lab"', async ({ page }) => {
  await open(page, { cos_attendance: { '2026-11-17': { CS305L_1400: 'attended' }, '2026-11-18': { CS305L_1400: 'skipped' } } });
  await hub(page, 'Database Management Systems');
  await page.locator('#page-subjects .hub-weeks-link').click();
  await expect(weeks(page).first().locator('.ew-top')).toHaveText(/16–21 Nov\s*lab 1 of 2/);
  await expect(weeks(page).first().locator('.ew-ex')).toHaveText(['Missed Wed 18, 2:00 PM lab']);
});

// The messy desk is 7 days from End-Sem, so a countdown card can arrive while the sheet is open.
// On a phone it moves above the sheet; on a laptop the sheet is a panel and the card sits left of it.
test('a toast never sits on the open sheet, phone, tablet or laptop', async ({ browser, baseURL }) => {
  const hit = (a: { x: number; y: number; width: number; height: number } | null, b: typeof a) =>
    !!a && !!b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
  for (const size of [{ width: 390, height: 844, phone: true }, { width: 800, height: 900, phone: false }, { width: 1280, height: 800, phone: false }]) {
    const ctx = await browser.newContext({ baseURL, viewport: { width: size.width, height: size.height }, isMobile: size.phone, hasTouch: size.phone, timezoneId: 'Asia/Kolkata' });
    const page = await ctx.newPage();
    await open(page);
    await hub(page, 'Data Structures');
    await page.locator('#page-subjects .hub-weeks-link').click();
    await expect(weeks(page)).toHaveCount(2);
    await page.evaluate(() => (window as any).showCelebration('📅', '7 days to End-Sem', 'Final stretch. You can do this.'));
    const cards = page.locator('#toast-container .toast');
    await expect(cards.first()).toBeVisible();
    await page.waitForTimeout(400);   // the enter transition
    // On a phone the sheet is tall, so only its title and Close must stay clear; on a laptop, the whole panel.
    const keep = size.phone ? [sheet(page).locator('#c2-sheet-title'), sheet(page).locator('.c2-x')] : [sheet(page)];
    for (const card of await cards.all()) {
      const box = await card.boundingBox();
      for (const k of keep) expect(hit(box, await k.boundingBox()), `${size.width}px`).toBe(false);
      // Whole card on screen, even beside the panel on a narrow tablet.
      expect(box!.x, `${size.width}px left edge`).toBeGreaterThanOrEqual(0);
    }
    await ctx.close();
  }
});

// Board pictures only: EW_SHOTS=<dir> saves the Subject page link and the open sheet. Skipped otherwise.
test('pictures for the review board', async ({ page, browser, baseURL }, info) => {
  const dir = process.env.EW_SHOTS;
  test.skip(!dir, 'set EW_SHOTS to a folder to save pictures');
  await open(page);
  await hub(page, 'Data Structures');
  await page.locator('#page-subjects .hub-weeks-link').scrollIntoViewIfNeeded();
  await page.screenshot({ path: `${dir}/${info.project.name}-link.png` });
  await page.locator('#page-subjects .hub-weeks-link').click();
  await expect(weeks(page)).toHaveCount(2);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${dir}/${info.project.name}-sheet.png` });
  if (info.project.name !== 'chromium-desktop') return;
  const ctx = await browser.newContext({ baseURL, viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Kolkata' });
  const wide = await ctx.newPage();
  await open(wide);
  await hub(wide, 'Data Structures');
  await wide.locator('#page-subjects .hub-weeks-link').click();
  await expect(weeks(wide)).toHaveCount(2);
  await wide.waitForTimeout(600);
  await wide.screenshot({ path: `${dir}/laptop-sheet.png` });
  await ctx.close();
});
