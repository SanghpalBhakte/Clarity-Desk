import { test, expect, type Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// The install card never covers an open sheet (#577, 6 Dec QA retest):
// the More sheet shares its layer, so tapping Settings hit the card until
// it was dismissed. While More or a modal is open the card is hidden; it
// comes back after, and a dismissed card stays gone.

test.use({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Kolkata' });

async function open(page: Page) {
  await page.clock.install({ time: new Date(MESSY_AT) });
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, { ...MESSY_DESK, ...MESSY_FLAGS });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).openMoreSheet === 'function');
  // The card as showInstallBanner builds it (id, class, Not now). Which
  // kind it is doesn't matter here: the rule is about where it sits.
  await page.evaluate(() => {
    const el = document.createElement('div');
    el.id = 'install-banner';
    el.className = 'install-banner';
    el.innerHTML = '<div class="install-banner-text"><strong>Install Clarity Desk</strong><span>Open it like an app.</span></div>'
      + '<div class="install-banner-actions"><button type="button" class="btn-secondary" onclick="dismissInstallBanner()">Not now</button></div>';
    document.body.appendChild(el);
  });
}

const card = (page: Page) => page.locator('#install-banner');

test('replaying a tour hides an existing install offer without dismissing it', async ({ page }) => {
  await open(page);
  await expect(card(page)).toBeVisible();
  await page.evaluate(() => (window as any).replayTour());
  await expect(page.locator('#tour-root')).toBeVisible();
  await expect(card(page)).toBeHidden();
  await page.getByRole('button', { name: 'Skip tour' }).click();
  await expect(card(page)).toBeVisible();
});

test('with the card showing, More → Settings opens Settings on the first tap', async ({ page }) => {
  await open(page);
  await expect(card(page)).toBeVisible();
  await page.locator('#bnav-more').click();
  await expect(card(page)).toBeHidden();
  // A real tap (no force): it must reach the Settings row, not the card.
  await page.locator('#more-sheet [data-nav="settings"]').click();
  await expect(page.locator('#page-settings')).toBeVisible();
  // The sheet closed, so the card is back.
  await expect(card(page)).toBeVisible();
});

test('closing More without choosing brings the card back', async ({ page }) => {
  await open(page);
  await page.locator('#bnav-more').click();
  await expect(card(page)).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(card(page)).toBeVisible();
});

test('a modal hides the card too, and it returns when the modal closes', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as any).showBaselineModal(null, 'manual'));
  await expect(page.locator('#baseline-modal-backdrop')).toBeVisible();
  await expect(card(page)).toBeHidden();
  await page.evaluate(() => document.getElementById('baseline-modal-backdrop')?.remove());
  await expect(card(page)).toBeVisible();
});

test('a dismissed card stays gone after More opens and closes', async ({ page }) => {
  await open(page);
  await card(page).getByRole('button', { name: 'Not now' }).click();
  await expect(card(page)).toHaveCount(0);
  await page.locator('#bnav-more').click();
  await page.keyboard.press('Escape');
  await expect(card(page)).toHaveCount(0);
});
