import { test, expect } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// ERP scan picker tells the truth (master QA handoff, 5 Dec 2026): the photo
// is sent to Clarity Desk's reader online, and the picker only takes images,
// so it must not say "scanned locally" or promise PDF files.

test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata' });

test('ERP scan picker says the photo is read online and asks for a screenshot, not a PDF', async ({ page }) => {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showBaselineModal === 'function');
  await page.evaluate(() => (window as any).showBaselineModal(null, 'scan'));

  const scan = page.locator('#ab-scan-section');
  await expect(scan).toBeVisible();
  await expect(scan).not.toContainText(/locally/i);
  await expect(scan).not.toContainText(/PDF exports/i);
  await expect(scan).toContainText('Your photo is sent to Clarity Desk’s reader online to read the numbers.');
  await expect(scan).toContainText('Using a PDF? Take a screenshot of it first.');
  await expect(scan.locator('#ab-scan-file-input')).toHaveAttribute('accept', 'image/*');
});
