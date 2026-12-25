import type { Page } from '@playwright/test';

// The message showing now, in the open tab or in the box: its full words, as read out
// (the tab itself shows a short form), and where it is drawn.
export async function said(page: Page): Promise<{ line1: string; line2: string; inTab: boolean }> {
  await page.waitForFunction(() => !!(window as any).toastState?.visible);
  return page.evaluate(() => {
    const t = (window as any).toastState.visible, text = (c: string) => t.el.querySelector(c)?.textContent || '';
    return { line1: text('.toast-line1'), line2: text('.toast-line2'), inTab: !!t.inTab };
  });
}

// Presses Undo wherever it is. The open tab says the result for a few seconds first, so this
// moves that message's own clock on to its Undo. `paused`: the test runs on page.clock.
export async function undo(page: Page, { paused = false } = {}) {
  if (!(await said(page)).inTab) { await page.locator('#toast-container .toast-show .toast-action').click(); return; }
  await page.evaluate(() => {
    const w = window as any, t = w.toastState.visible;
    t.startedAt = Date.now() - (t.tabTotal - (t.tab.hold ?? 8000)) - 10;
    w.tabAnswer.sync(t);
  });
  if (paused) await page.clock.runFor(400); else await page.waitForTimeout(400);   // it ignores taps as it arrives
  await page.locator('.cd-say[data-phase="do"]').click();
}
