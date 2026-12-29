import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';
import { stubOnlineReader } from './helpers/online-reader';

// The start screen a reel link opens (/?ref=reel#start=photo, start-link.js): a corridor
// with an example day, one main button, and the student's own rooms once a timetable is saved.

const LINK = '/?ref=reel#start=photo';
const PHOTO = { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') };
const WEEK = [
  { day: 'Mon', time: '09:00', end: '10:00', subject: 'Data Structures', code: 'DS', type: 'lecture', room: 'B-204' },
  { day: 'Mon', time: '10:00', end: '11:00', subject: 'Human Values', code: 'UHV', type: 'lecture', room: '' },
  { day: 'Mon', time: '14:00', end: '16:00', subject: 'Digital Electronics', code: 'DE', type: 'lab', room: 'Lab 2' },
  { day: 'Tue', time: '09:00', end: '10:00', subject: 'Maths III', code: 'M3', type: 'lecture', room: 'B-110' },
];
const INSTAGRAM = 'Mozilla/5.0 (Linux; Android 13; SM-A145F Build/TP1A; wv) AppleWebKit/537.36 Chrome/120.0 Mobile Safari/537.36 Instagram 312.0.0.34.111 Android';
const INSTAGRAM_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 312.0.0';

const start = (page: Page) => page.locator('#onboarding-backdrop.sl');
const heading = (page: Page) => start(page).getByRole('heading', { level: 1 });
const button = (page: Page, name: string) => start(page).getByRole('button', { name, exact: true });

async function open(page: Page, seed: Record<string, string> = {}, at = '2026-12-28T08:10:00+05:30', url = LINK) {
  await page.clock.install({ time: new Date(at) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, seed);
  await page.goto(url);
}

// The link opened again in the same browser (a hash change alone would not reload the app).
async function reopen(page: Page) {
  await page.goto('about:blank');
  await page.goto(LINK);
}

async function scan(page: Page, tap = () => button(page, 'Use my timetable photo').click()) {
  const chooser = page.waitForEvent('filechooser');
  await tap();
  await (await chooser).setFiles(PHOTO);
  await page.locator('#scan-photo-anyway-btn').click();   // the 1x1 photo is too small for the photo check
  await expect(page.locator('#tt-preview-backdrop')).toBeVisible({ timeout: 20_000 });
}

test.use({ viewport: { width: 393, height: 852 } });

test('a reel link opens the corridor, and tapping walks through the example day', async ({ page }) => {
  await open(page);
  await expect(heading(page)).toHaveText('Data Structures. This door, 12 minutes.');
  await expect(page.locator('#onboarding-modal-box')).toHaveCount(0);
  for (const line of ['Then Maths, at 11.', 'Database Lab after lunch, 2 PM.', 'That’s the whole day. Chai?']) {
    await button(page, 'Walk to the next').click();
    await expect(heading(page)).toHaveText(line);
  }
  await button(page, 'Start the day again').click();
  await expect(heading(page)).toHaveText('Data Structures. This door, 12 minutes.');
  // Looking around saves no desk and does not mark the welcome as seen.
  expect(await page.evaluate(() => ['cos_custom_timetable', 'cos_timetable_choice', 'cos_onboarding_dismissed', 'cos_custom_tasks'].filter((k) => localStorage.getItem(k)))).toEqual([]);
});

test('photo, review, save: the doors become the student’s own rooms, then Today opens', async ({ page }) => {
  await stubOnlineReader(page, { schedule: WEEK });
  await open(page, { cos_photo_reading: 'online' });
  await page.evaluate(() => { (window as any).Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: '', words: [] } }) }) }; });
  await scan(page);
  // Closing the review saves nothing and comes back to the same screen.
  await page.evaluate(() => document.getElementById('tt-preview-backdrop')!.remove());
  await expect(button(page, 'Use my timetable photo')).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem('cos_custom_timetable'))).toBeNull();

  await scan(page);
  await page.locator('#tt-preview-backdrop .btn-primary[onclick^="confirmSaveExtractedTimetable"]').click();
  await expect(heading(page)).toHaveText('Your Monday. First door, 9 AM.');
  await expect(button(page, 'Use my timetable photo')).toHaveCount(0);
  for (const line of ['No room for UHV yet. Add it any time.', /^Then .+, at 2 PM\.$/, 'That’s your whole Monday. Chai?']) {
    await button(page, 'Walk to the next').click();
    await expect(heading(page)).toHaveText(line);
  }
  // No reminder question on top of the moment.
  await page.clock.runFor(3000);
  await expect(page.locator('.modal-backdrop')).toHaveCount(1);
  await button(page, 'Open my desk').click();
  await expect(start(page)).toHaveCount(0);
  await expect(page.locator('#page-dashboard')).toContainText('Data Structures');
  await expect(page).toHaveURL(/#dashboard$/);
  expect(await page.evaluate(() => (document.querySelector('.app-shell') as any).inert)).toBe(false);
});

test('Type it in goes to the Timetable page, also from the photo question', async ({ page }) => {
  await open(page);
  await button(page, 'Type it in').click();
  await expect(start(page)).toHaveCount(0);
  await expect(page.locator('#tt-entry-modal-backdrop')).toBeVisible();

  await page.evaluate(() => localStorage.clear());
  await reopen(page);
  await button(page, 'Use my timetable photo').click();
  await page.locator('#photo-choice-backdrop').getByRole('button', { name: /Type it in/ }).click();
  await expect(page.locator('#tt-entry-modal-backdrop')).toBeVisible();
  await expect(start(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#timetable$/);
});

test('Just add a deadline and Log in open the normal welcome', async ({ page }) => {
  await open(page);
  await button(page, 'Just add a deadline').click();
  await expect(page.locator('#onboarding-modal-box .ob-hero')).toHaveText('What’s due next?');
  await expect(start(page)).toHaveCount(0);
  await reopen(page);
  await button(page, 'Log in').click();
  await expect(page.locator('#onboarding-modal-box')).toContainText('Continue with Google');
});

test('a refresh stays here; Escape goes to Today', async ({ page }) => {
  await open(page);
  await expect(heading(page)).toBeVisible();
  await expect(page).toHaveURL(/\?ref=reel#start=photo$/);
  await page.reload();
  await expect(button(page, 'Use my timetable photo')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(start(page)).toHaveCount(0);
  await expect(page).toHaveURL(/#dashboard$/);
});

test('someone with a desk gets Today as usual', async ({ page }) => {
  await open(page, { ...MESSY_DESK, ...MESSY_FLAGS }, MESSY_AT);
  await page.waitForFunction(() => typeof (window as any).triggerTimetableImport === 'function');
  await expect(page.locator('#page-dashboard')).toBeVisible();
  await page.clock.runFor(1000);
  await expect(page.locator('#onboarding-backdrop')).toHaveCount(0);
});

test('someone who closed the welcome and added nothing still gets this screen', async ({ page }) => {
  await open(page, { cos_onboarding_dismissed: '"true"', cos_timetable_choice: '"clean"' });
  await expect(button(page, 'Use my timetable photo')).toBeVisible();
});

test('if the screen’s file cannot load, the normal welcome opens', async ({ page }) => {
  await page.route('**/start-link.js', (r) => r.abort());
  await open(page);
  await expect(page.locator('#onboarding-modal-box .ob-hero')).toBeVisible();
});

test.describe('inside Instagram', () => {
  test.use({ userAgent: INSTAGRAM });
  test('Open in Chrome comes first and carries the link; Stay shows the start screen', async ({ page }) => {
    await open(page);
    await expect(heading(page)).toHaveText('Open this in Chrome first.');
    await expect(start(page)).toContainText('Instagram can forget your desk when it closes.');
    await expect(start(page).getByRole('link', { name: 'Open in Chrome' })).toHaveAttribute('href', /^intent:\/\/[^/]+\/\?ref=reel#start=photo#Intent;scheme=https;package=com\.android\.chrome;end$/);
    await expect(button(page, 'Use my timetable photo')).toHaveCount(0);
    await page.clock.runFor(2000);
    await button(page, 'Stay in Instagram').click();
    await expect(button(page, 'Use my timetable photo')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.clock.runFor(3000);
    await expect(page.locator('#inapp-banner')).toHaveCount(0);   // already answered
  });
});

test.describe('inside Instagram on an iPhone', () => {
  test.use({ userAgent: INSTAGRAM_IOS });
  test('Copy link comes first', async ({ page }) => {
    await open(page);
    await expect(heading(page)).toHaveText('Open this in Safari first.');
    await expect(button(page, 'Copy link')).toBeVisible();
    await expect(button(page, 'Stay in Instagram')).toBeVisible();
  });
});

for (const size of [{ width: 393, height: 852 }, { width: 360, height: 640 }, { width: 320, height: 640 }, { width: 740, height: 360 }, { width: 1440, height: 900 }]) {
  test(`every button is reachable and 44 px tall at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await open(page);
    for (const name of ['Log in', 'Walk to the next', 'Use my timetable photo', 'Type it in', 'Just add a deadline']) {
      const b = button(page, name);
      await b.scrollIntoViewIfNeeded();
      await expect(b).toBeInViewport({ ratio: 1 });
      expect((await b.boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (size.height >= 640) expect(await start(page).evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  });
}

// The same corridor as every new student's first screen (no link): it shows first, asks last.
test.describe('a new student', () => {
  const first = (page: Page, seed: Record<string, string> = {}) => open(page, seed, undefined, '/');
  const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

  test('walks three doors, is asked at the last, looks inside the example desk and opens the app', async ({ page }) => {
    await first(page);
    await expect(heading(page)).toHaveText('FF-24. In 12 minutes.');
    await expect(button(page, 'Open the app')).toBeVisible();
    await expect(page.getByText(/new version/i)).toHaveCount(0);
    await button(page, 'Next door').click();
    await expect(heading(page)).toHaveText('Yes. You can miss 3.');
    await expect(button(page, 'Make it my day')).toHaveCount(0);
    await button(page, 'Next door').click();
    await expect(button(page, 'Make it my day')).toBeVisible();
    await button(page, 'See an example day').click();
    await expect(page.getByRole('complementary', { name: 'Example desk' })).toBeVisible();
    await page.getByRole('button', { name: 'Close the example' }).click();
    await expect(heading(page)).toHaveText('FF-24. In 12 minutes.');
    await button(page, 'Open the app').click();
    await expect(start(page)).toHaveCount(0);
  });

  test('Not now comes back here; a saved photo turns the doors into their own rooms', async ({ page }) => {
    await stubOnlineReader(page, { schedule: WEEK });
    await first(page, { cos_photo_reading: 'online' });
    await page.evaluate(() => { (window as any).Tesseract = { createWorker: async () => ({ recognize: async () => ({ data: { text: '', words: [] } }) }) }; });
    await button(page, 'Add mine').click();
    const sheet = page.locator('#add-tt-choice-backdrop');
    await sheet.getByRole('button', { name: 'Not now' }).click();
    await expect(start(page)).toHaveJSProperty('inert', false);
    await button(page, 'Add mine').click();
    await scan(page, () => sheet.getByRole('button', { name: /Take a photo/ }).click());
    await page.locator('#tt-preview-backdrop .btn-primary[onclick^="confirmSaveExtractedTimetable"]').click();
    await expect(heading(page)).toHaveText('Your Monday. First door, 9 AM.');
    await expect(button(page, 'Add mine')).toHaveCount(0);
    await button(page, 'Open my desk').click();
    await expect(page.locator('#page-dashboard')).toContainText('Data Structures');
  });

  test('without a timetable: one tap to self-study', async ({ page }) => {
    await first(page);
    await button(page, 'Add mine').click();
    await page.getByRole('button', { name: 'I don’t have a timetable' }).click();
    await expect(start(page)).toHaveCount(0);
    expect(JSON.parse((await stored(page, 'cos_profile'))!).studyMode).toBe('self');
    await page.reload();
    await expect(page.locator('#page-dashboard > *').first()).toBeAttached();
    await expect(page.locator('#onboarding-backdrop')).toHaveCount(0);
  });

  test('if the file is stuck, the old welcome opens', async ({ page }) => {
    await page.route('**/start-link.js', () => {});
    await first(page);
    await expect(page.locator('#onboarding-backdrop')).toBeAttached();
    await page.clock.runFor(2600);
    await expect(page.locator('#onboarding-modal-box .ob-hero')).toBeVisible();
  });

  test('someone with a desk never sees it', async ({ page }) => {
    await first(page, { ...MESSY_DESK });
    await expect(page.locator('#page-dashboard > *').first()).toBeAttached();
    await page.clock.runFor(500);
    await expect(page.locator('#onboarding-backdrop')).toHaveCount(0);
  });

  test('fits a 320x568 phone with every button reachable', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 568 });
    await first(page);
    for (const names of [['Log in', 'Next door', 'Open the app', 'Add mine'], ['Next door'], ['Make it my day', 'Open the app', 'See an example day']]) {
      for (const name of names) {
        await expect(button(page, name)).toBeInViewport({ ratio: 1 });
        expect((await button(page, name).boundingBox())!.height, name).toBeGreaterThanOrEqual(44);
      }
      if (names.includes('Next door')) await button(page, 'Next door').click();
    }
    expect(await start(page).evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1);
  });
});
