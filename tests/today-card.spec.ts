import { test, expect, Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS } from './messy-desk.mjs';

// Today's card (#716): two sides, turned by a swipe or its button. Only one side is ever on screen, a swipe on
// it never marks anything, and marking is the buttons on the front.
test.use({ timezoneId: 'Asia/Kolkata' });
async function open(page: Page, time: string, extra: Record<string, string> = {}, width = 393) {
  await page.setViewportSize({ width, height: 852 });
  await page.addInitScript((d: Record<string, string>) => { if (location.protocol === 'about:' || localStorage.zz) return; Object.entries(d).forEach(([k, v]) => localStorage.setItem(k, v)); localStorage.zz = '1'; }, { ...MESSY_DESK, ...MESSY_FLAGS, ...extra } as any);
  await page.clock.setFixedTime(new Date(`2026-11-24T${time}:00+05:30`));
  await page.goto('about:blank');   // the same address with a # would not load again
  await page.goto('/#dashboard');
  const card = page.locator('#page-dashboard .c2-card');
  await expect(card).toHaveCount(1);
  return card;
}
const marks = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance') || '{}')['2026-11-24']);
const isBack = (page: Page) => page.evaluate(() => { const [f, b] = [...document.querySelectorAll('#page-dashboard .c2-side')] as HTMLElement[]; return f.inert && !b.inert; });
// A real finger. `ms` between moves decides whether it is a pull or a flick.
async function swipe(page: Page, dx: number, { dy = 0, steps = 12, ms = 14, rest = 0 } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const b = (await page.locator('#page-dashboard .c2-card').boundingBox())!;
  const x = b.x + b.width / 2 - dx / 2, y = b.y + 100;
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + (dx * i) / steps, y: y + (dy * i) / steps }] }); await page.waitForTimeout(ms); }
  if (rest) await page.waitForTimeout(rest);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const settled = (page: Page) => expect.poll(() => page.evaluate(() => (document.querySelector('#page-dashboard .c2-turner') as HTMLElement).style.transform)).toBe('');

test.describe('turning', () => {
  test.use({ hasTouch: true });
  test('a swipe either way turns it over and back, and marks nothing', async ({ page }) => {
    await open(page, '10:20');
    const before = await marks(page);
    await swipe(page, -240); await settled(page);
    expect(await isBack(page)).toBe(true);
    await swipe(page, 240); await settled(page);
    expect(await isBack(page)).toBe(false);
    expect(await marks(page)).toEqual(before);
    await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);   // the end of a swipe is not a tap
  });
  test('a small slow pull falls back; a short flick goes over', async ({ page }) => {
    await open(page, '10:20');
    await swipe(page, -70, { rest: 150 }); await settled(page);
    expect(await isBack(page)).toBe(false);
    await swipe(page, -90, { steps: 4, ms: 4 }); await settled(page);
    expect(await isBack(page)).toBe(true);
  });
  test('mid-turn only one side shows, and it is never mirrored', async ({ page }) => {
    await open(page, '10:20');
    await page.evaluate(() => {
      const seen: string[] = ((window as any).__seen = []);
      new MutationObserver(() => {
        const t = document.querySelector('#page-dashboard .c2-turner') as HTMLElement;
        const m = new DOMMatrix(getComputedStyle(t).transform), up = [...t.querySelectorAll('.c2-side')].filter((s) => getComputedStyle(s).visibility !== 'hidden').length;
        seen.push(`${m.a > 0 ? 'right way' : 'MIRRORED'} ${up}`);
      }).observe(document.querySelector('#page-dashboard .c2-turner')!, { attributes: true, attributeFilter: ['style'] });
    });
    await swipe(page, -260); await settled(page);
    const seen: string[] = await page.evaluate(() => (window as any).__seen);
    expect(seen.length).toBeGreaterThan(8);
    expect([...new Set(seen)]).toEqual(['right way 1']);
  });
  test('scrolling over the card does not turn it', async ({ page }) => {
    await open(page, '10:20');
    await swipe(page, 14, { dy: -160 });
    await page.waitForTimeout(200);
    expect(await isBack(page)).toBe(false);
    expect(await page.evaluate(() => (document.querySelector('#page-dashboard .c2-turner') as HTMLElement).style.transform)).toBe('');
  });
});

test('a swipe the phone takes over (its own back gesture) puts the card back and marks nothing', async ({ page }) => {
  await open(page, '10:20');
  const before = await marks(page);
  await page.evaluate(() => {
    const f = document.querySelector('#page-dashboard .c2-card .front h2') as HTMLElement, y = f.getBoundingClientRect().top + 5;
    const ev = (type: string, x: number) => f.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: x, clientY: y, button: 0 }));
    ev('pointerdown', 30);
    for (let i = 1; i <= 12; i++) ev('pointermove', 30 + i * 18);
    ev('pointercancel', 246);
  });
  await settled(page);
  expect(await isBack(page)).toBe(false);
  expect(await marks(page)).toEqual(before);
});

test('before class, the keyboard opens the class details from its name and comes back to it', async ({ page }) => {
  const card = await open(page, '11:05'), name = card.locator('.front h2 button');
  await name.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('body')).toHaveClass(/c2-sheeted/);
  await page.keyboard.press('Escape');
  await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
  await expect(name).toBeFocused();
});

test('the button turns it from the keyboard and focus follows to the other side', async ({ page }) => {
  const card = await open(page, '10:20');
  await card.locator('.front .c2-turn').focus();
  await page.keyboard.press('Enter');
  await expect(card.locator('.back .c2-turn')).toBeFocused();
  await expect(card.locator('.back')).toContainText('68%');
  await expect(card.locator('.back')).toContainText('Go to the next 8 to reach 75%.');
  await expect(card.locator('.back')).toContainText('8085 lab write-up');
  await page.keyboard.press('Enter');
  await expect(card.locator('.front .c2-turn')).toBeFocused();
});

test('Reduce Motion: it swaps sides at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const card = await open(page, '10:20');
  await card.locator('.front .c2-turn').click();
  expect(await isBack(page)).toBe(true);
  expect(await page.evaluate(() => (document.querySelector('#page-dashboard .c2-turner') as HTMLElement).style.transform)).toBe('');
});

test('a mark keeps the side it is on; the next class starts on the front', async ({ page }) => {
  const card = await open(page, '10:20');
  await card.locator('.front .c2-turn').click();
  await expect(card.locator('.back .c2-turn')).toBeFocused();
  await page.getByRole('button', { name: /^Yes, present in/ }).click();
  await expect(page.locator('.c2-went')).toHaveCount(0);
  expect(await isBack(page)).toBe(true);
  await page.clock.setFixedTime(new Date('2026-11-24T11:05:00+05:30'));
  await page.evaluate(() => { (window as any).navigate('timetable'); (window as any).navigate('dashboard'); });
  await expect(card.locator('.front h2')).toHaveText('Computer Organisation and Architecture');
  expect(await isBack(page)).toBe(false);
});

test('Present and Absent on the front mark this class; Change opens every choice', async ({ page }) => {
  const card = await open(page, '10:20');
  await card.getByRole('button', { name: /^Absent/ }).click();
  expect(await marks(page)).toMatchObject({ EC303_1000: 'skipped' });
  await expect(card.locator('.front')).toContainText('Absent');
  await card.getByRole('button', { name: /^Change/ }).click();
  await expect(page.locator('#c2-sheet').getByRole('button', { name: /^Didn't happen/ })).toBeVisible();
});

test('the question asks about one ended class at a time and saves the answer', async ({ page }) => {
  await open(page, '11:05');
  const ask = page.locator('#page-dashboard .c2-went');
  await expect(ask).toContainText('Went to UHV?');
  await expect(ask).toContainText("It's at 64%, 1 more to mark");
  for (const b of await ask.getByRole('button').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await ask.getByRole('button', { name: /^No/ }).click();
  await expect(ask).toContainText('Went to DEMP?');
  expect(Object.values(await marks(page)).sort()).toEqual(['attended', 'skipped']);
  await ask.getByRole('button', { name: /^Yes/ }).click();
  await expect(ask).toHaveCount(0);
});

test('"Can I skip this?" turns the card to the answer', async ({ page }) => {
  const card = await open(page, '11:05');
  await card.getByRole('button', { name: 'Can I skip this?' }).click();
  await expect(card.locator('.back .c2-turn')).toBeFocused();
  await expect(card.locator('.back')).toContainText('If you go, 75%. If you skip, 71%, under the 75% rule.');
});

test('phone: the day and the tasks each fold into one line, and open in place', async ({ page }) => {
  await open(page, '10:20');
  const today = page.locator('#page-dashboard');
  await expect(today.locator('.c2-row:not(.t)')).toHaveCount(1);
  await expect(today.locator('.c2-row:not(.t)')).toContainText('Next');
  await expect(today.locator('.c2-row.t')).toHaveCount(1);
  await expect(today.locator('.stale-line')).toContainText('3 Late');
  await expect(today.locator('.stale-more')).toHaveText('8 more to do');
  const fold = today.locator('.c2-list-toggle');
  await expect(fold).toContainText('5 more classes, until 5:30 PM');
  await fold.click();
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await expect(fold).toBeFocused();
  await expect(today.locator('.c2-row:not(.t)')).toHaveCount(7);   // the next, the five, and the one still to mark
});

test('classes over: the card finishes the marking, or opens the list', async ({ page }) => {
  const card = await open(page, '18:20');
  await expect(card.locator('.front h2')).toHaveText('1 of 9 marked');
  await card.getByRole('button', { name: 'One by one' }).click();
  await expect(page.locator('#page-dashboard .c2-list-toggle')).toHaveAttribute('aria-expanded', 'true');
  await card.getByRole('button', { name: 'All 8 present' }).click();
  await expect(card.locator('.front h2')).toHaveText('All 9 marked');
  expect(Object.values(await marks(page)).every((v) => v === 'attended')).toBe(true);
});

for (const width of [320, 360, 412, 1280]) test(`${width}px: neither side spills, and every button is 44px`, async ({ page }) => {
  for (const time of ['10:20', '11:05', '18:20']) {
    const card = await open(page, time, {}, width);
    for (const side of ['front', 'back']) {
      if (side === 'back') { await card.locator('.front .c2-turn').click(); await expect(card.locator('.back .c2-turn')).toBeFocused(); }
      const bad = await card.locator(`.${side}`).evaluate((e) => [e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1 ? 'spills' : '', ...[...e.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height < 43.5).map((b) => b.textContent)].filter(Boolean));
      expect(bad, `${time} ${side}`).toEqual([]);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});
