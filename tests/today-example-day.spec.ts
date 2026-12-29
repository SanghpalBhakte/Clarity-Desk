import { test, expect } from '@playwright/test';

// The empty Today setup card opens the corridor of the first screen again. It is labelled as an
// example, saves nothing, and focus returns to the link. If its file can't load, the sheet opens.

test('empty Today opens the example day, saves nothing and returns focus', async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Add timetable/ })).toBeVisible();
  const before = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith('cos_')).sort().map(k => [k, k === 'cos_usage' ? '' : localStorage.getItem(k)])));
  const link = page.getByRole('button', { name: 'See an example day' });
  await link.focus();
  await page.keyboard.press('Enter');
  const sample = page.locator('#onboarding-backdrop.sl');
  await expect(sample).toBeVisible();
  await expect(sample).toContainText('An example day.');
  await page.keyboard.press('Escape');
  await expect(sample).toHaveCount(0);
  await expect(link).toBeFocused();
  await link.click();
  await sample.getByRole('button', { name: 'Open the app' }).click();
  await expect(link).toBeFocused();
  const after = await page.evaluate(() => JSON.stringify(Object.keys(localStorage).filter(k => k.startsWith('cos_')).sort().map(k => [k, k === 'cos_usage' ? '' : localStorage.getItem(k)])));
  expect(after).toBe(before);
  await expect(page.getByRole('button', { name: /Add timetable/ })).toBeVisible();
});
