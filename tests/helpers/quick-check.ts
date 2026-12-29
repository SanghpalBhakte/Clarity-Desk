import type { Page } from '@playwright/test';

// Quick check is hidden, not deleted: OLD_QUICK_CHECK in app.js brings back its buttons and the old line on
// Today. Specs about it turn the switch on, so the way back keeps working.
export const oldQuickCheck = (page: Page) => page.route(/\/app\.js(\?|$)/, async (route) => {
  const res = await route.fetch(), body = await res.text();
  if (!body.includes('const OLD_QUICK_CHECK = false')) throw new Error('OLD_QUICK_CHECK is missing from app.js');
  await route.fulfill({ response: res, body: body.replace('const OLD_QUICK_CHECK = false', 'const OLD_QUICK_CHECK = true') });
});
