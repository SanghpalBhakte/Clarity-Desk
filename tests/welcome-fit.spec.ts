import { test, expect, Page } from '@playwright/test';

// The welcome is one phone screen: Review, the other ways in, Add my timetable,
// "More options" and "Example day" are all visible
// without scrolling; self-study and both tours open
// from that row. A "New version" message never covers it: it waits until
// the welcome closes.

const sizes = [{ width: 375, height: 812 }, { width: 375, height: 667 }];

async function freshWelcome(page: Page) {
  await page.goto('/');
  await expect(page.locator('#onboarding-modal-box')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Task or deadline', exact: true }))
    .toHaveAttribute('placeholder', 'e.g. Lab report Friday at 5 PM');
  // Let the entrance motion settle before measuring.
  await page.waitForTimeout(1200);
}

for (const size of sizes) {
  test(`welcome fits one screen at ${size.width}x${size.height}`, async ({ page }) => {
    await page.setViewportSize(size);
    await freshWelcome(page);
    for (const name of ['Review deadline', 'Paste a class group message', 'Keep a notice photo open while I type', 'Add my timetable', 'Example day', 'Log in']) {
      await expect(page.locator('#onboarding-modal-box').getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
    }
    await expect(page.locator('#onboarding-modal-box').getByText('More options')).toBeInViewport({ ratio: 1 });
    const overflow = await page.evaluate(() => {
      const b = document.getElementById('onboarding-backdrop')!;
      return { scroll: b.scrollHeight - b.clientHeight, wide: document.documentElement.scrollWidth - innerWidth };
    });
    expect(overflow.scroll).toBeLessThanOrEqual(1);
    expect(overflow.wide).toBeLessThanOrEqual(0);
  });
}

test('the smallest phones (320x640) scroll down, never sideways, to every option once opened', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await freshWelcome(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.locator('#onboarding-modal-box').getByText('More options').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  for (const name of ['Tour the full app', 'Tour Today', 'Example day', 'Log in']) {
    const b = page.locator('#onboarding-modal-box').getByRole('button', { name, exact: true });
    await b.scrollIntoViewIfNeeded();
    await expect(b).toBeInViewport({ ratio: 1 });
  }
});

// The message, in the open tab or in the box.
const NEWS = (page: Page) => page.locator('.cd-say[data-t="New version"], .cd-say[data-t="Switch"], #toast-container .toast[data-key="note:version"]');

test('a new version waits until the welcome closes, then shows', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await freshWelcome(page);
  await page.evaluate(() => (window as any).showUpdateAvailableBanner());
  await expect(NEWS(page)).toHaveCount(0);
  await page.locator('#onboarding-backdrop').getByText('More options').click();
  await page.getByRole('button', { name: 'Tour Today' }).click();
  await expect(page.locator('#onboarding-backdrop')).toHaveCount(0);
  await expect(NEWS(page)).toHaveCount(1);
});

test('a new version already showing steps back when the welcome opens, and returns after it', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.addInitScript(() => { localStorage.setItem('cos_onboarding_dismissed', 'true'); localStorage.setItem('cos_onboarding_done', '1'); });
  await page.goto('/');
  await page.waitForFunction(() => !!(window as any).tabAnswer);
  await page.evaluate(() => (window as any).showUpdateAvailableBanner());
  await expect(NEWS(page)).toHaveCount(1);
  await page.evaluate(() => (window as any).showOnboardingModal());
  await expect(NEWS(page)).toHaveCount(0);
  await page.evaluate(() => (window as any).dismissOnboarding());
  await expect(NEWS(page)).toHaveCount(1);
});

test('a returning student is told of a new version at once', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showUpdateAvailableBanner === 'function');
  await page.evaluate(() => (window as any).showUpdateAvailableBanner());
  await expect(NEWS(page)).toHaveCount(1);
});
