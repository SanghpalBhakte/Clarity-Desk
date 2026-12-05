import type { Page } from '@playwright/test';

// What the app calls the device (GLOSSARY → This phone, #476): "this computer" when the main
// pointer is a mouse or trackpad, "this phone" on a touch screen (Pixel 7, or a spec that sets
// hasTouch/isMobile). Asks the page, so test.use() overrides count.
export async function thisPhone(page: Page): Promise<string> {
  const fine = await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches);
  return fine ? 'this computer' : 'this phone';
}
