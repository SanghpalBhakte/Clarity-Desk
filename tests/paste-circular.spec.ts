import { test, expect, Page } from '@playwright/test';

// ==================================================================
// Clarity Desk: PASTE A MESSAGE OR CIRCULAR
// ==================================================================
// Plain text (a circular, a notice, an email) goes through the same
// review list as a WhatsApp chat: dates are found, and nothing is saved
// until the student confirms.
// Run: npm run test:pwa-smoke
// ==================================================================

const CIRCULAR = 'Circular: Exam form last date is 30/10/2026 at the accounts office.\nFee receipt must be attached.';

async function openTasks(page: Page) {
  await page.clock.setFixedTime(new Date('2026-10-20T10:00:00'));
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    localStorage.setItem('cos_timetable_choice', 'aids');
  });
  await page.goto('/#assignments', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof (window as any).showWhatsAppImport === 'function');
}

const savedTasks = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]').length);

test('the empty Tasks page offers "Paste a message or circular"', async ({ page }) => {
  await openTasks(page);
  await expect(page.getByRole('button', { name: /Paste a message or circular/ })).toBeVisible();
  await expect(page.getByText('Paste from WhatsApp')).toHaveCount(0);
});

test('a pasted circular is reviewed first and saved only when confirmed', async ({ page }) => {
  await openTasks(page);
  await page.getByRole('button', { name: /Paste a message or circular/ }).click();
  await expect(page.getByTestId('wa-import-modal')).toContainText('Paste a message or circular');
  await page.getByTestId('wa-paste').fill(CIRCULAR);
  await page.getByTestId('wa-find').click();
  await expect(page.getByTestId('wa-summary')).toContainText('Found 1 upcoming');
  expect(await savedTasks(page)).toBe(0);                 // review only, nothing written yet
  // "Find deadlines" redraws the modal under the still pointer, so Chrome keeps a
  // stale :hover on Import; the global 1px hover lift then flickers while
  // Playwright waits for "stable" and the click hangs. A real tap is not affected.
  // Move the pointer away first, then click for real.
  await page.mouse.move(0, 0);
  await page.getByTestId('wa-import').click();
  await expect.poll(() => savedTasks(page)).toBe(1);
  const t = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks')!)[0]);
  expect(t.dueDate).toBe('2026-10-30');
});

test('pasted text with no date saves nothing and says so', async ({ page }) => {
  await openTasks(page);
  await page.evaluate(() => (window as any).showWhatsAppImport());
  await page.getByTestId('wa-paste').fill('Please keep your ID cards with you.');
  await page.getByTestId('wa-find').click();
  await expect(page.getByText('No deadlines found')).toBeVisible();
  expect(await savedTasks(page)).toBe(0);
});

test('the import opens and finds deadlines with no network (module and parser are precached)', async ({ context, page }) => {
  await openTasks(page);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await context.setOffline(true);
  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof (window as any).showWhatsAppImport === 'function');
    await page.evaluate(() => (window as any).showWhatsAppImport());
    await page.getByTestId('wa-paste').fill(CIRCULAR);
    await page.getByTestId('wa-find').click();
    await expect(page.getByTestId('wa-summary')).toContainText('Found 1 upcoming');
  } finally {
    await context.setOffline(false);
  }
});

// Pre-rollout review (11 Dec 2026): "at 5:00 PM" was saved as 5:00 AM. The
// whole path: paste -> preview -> import -> Calendar -> Edit task -> reload.
test.describe('a written PM time stays PM from paste to Calendar and the task editor', () => {
  test.use({ timezoneId: 'Asia/Kolkata' });

  const GROUP = [
    'SY AI&DS class group',
    'Please submit the Computer Networks lab journal by Monday, 14 December 2026 at 9:30 AM. Bring your signed practical sheets.',
    'DBMS assignment deadline extended from 15 December 2026 to Thursday, 17 December 2026 at 5:00 PM. Submit on the college portal.',
    'Okay ma’am, thank you!',
  ].join('\n');
  const tasks = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]'));
  const dbmsTask = async (page: Page) => (await tasks(page)).find((t: any) => /DBMS/.test(t.title));
  const openCalendarOn = async (page: Page, key: string) => {
    await page.evaluate((k) => { (window as any).navigateTo('calendar'); (window as any).calSelectDate(k); }, key);
    return page.getByRole('region', { name: 'Thursday, 17 Dec' }).locator('.cal-item').filter({ hasText: 'DBMS' });
  };

  test('preview, import, Calendar, edit, clear the time, reload', async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-11T10:00:00+05:30'));
    await page.addInitScript(() => {
      localStorage.setItem('cos_onboarding_dismissed', 'true');
      localStorage.setItem('cos_onboarding_done', '1');
      localStorage.setItem('cos_timetable_choice', 'aids');
    });
    await page.goto('/#assignments', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof (window as any).showWhatsAppImport === 'function');

    // Preview
    await page.evaluate(() => (window as any).showWhatsAppImport());
    await page.getByTestId('wa-paste').fill(GROUP);
    await page.getByTestId('wa-find').click();
    await expect(page.getByTestId('wa-summary')).toContainText('Found 2 upcoming');
    const cn = page.locator('.wa-row').filter({ hasText: 'Computer Networks' });
    const dbms = page.locator('.wa-row').filter({ hasText: 'DBMS' });
    await expect(cn.locator('.wa-title')).toHaveText('Computer Networks lab journal');
    await expect(dbms.locator('.wa-title')).toHaveText('DBMS assignment');
    await expect(cn).toContainText('9:30 AM');
    await expect(dbms).toContainText('Thu 17 Dec');
    await expect(dbms).toContainText('5:00 PM');
    await expect(dbms).not.toContainText('5:00 AM');
    await dbms.locator('.wa-row-main').click();
    await expect(dbms.locator('.wa-orig')).toHaveText(GROUP.split('\n')[2]);
    await expect(dbms.locator('input[id^="wa-t-"]')).toHaveValue('DBMS assignment');
    expect(await savedTasks(page)).toBe(0);
    await expect(dbms.locator('input[type="time"]').first()).toHaveValue('17:00');

    // Import
    await page.mouse.move(0, 0);
    await page.getByTestId('wa-import').click();
    await expect.poll(async () => (await tasks(page)).length).toBe(2);
    expect(await tasks(page)).toContainEqual(expect.objectContaining({
      title: 'Computer Networks lab journal', dueDate: '2026-12-14', startTime: '09:30', description: GROUP.split('\n')[1],
    }));
    let t = await dbmsTask(page);
    expect(t.title).toBe('DBMS assignment');
    expect(t).toMatchObject({ dueDate: '2026-12-17', startTime: '17:00', source: 'whatsapp' });
    expect(t.description).toContain('extended from 15 December 2026 to Thursday, 17 December 2026 at 5:00 PM');

    // Calendar, after a reload
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof (window as any).calSelectDate === 'function');
    const calItem = await openCalendarOn(page, '2026-12-17');
    await expect(calItem.locator('.cal-item-time')).toHaveText('5:00 PM');

    // Edit task from the Calendar: the due time is shown and kept through a title edit
    await calItem.click();
    const time = page.getByTestId('task-due-time');
    await expect(time).toHaveValue('17:00');
    await page.getByTestId('task-title').fill('DBMS assignment (portal)');
    await page.getByTestId('task-save').click();
    await expect.poll(async () => (await dbmsTask(page))?.startTime).toBe('17:00');
    await expect((await openCalendarOn(page, '2026-12-17')).locator('.cal-item-time')).toHaveText('5:00 PM');

    // Re-importing the same message is still recognised after the title rename
    await page.evaluate(() => (window as any).showWhatsAppImport());
    await page.getByTestId('wa-paste').fill(GROUP);
    await page.getByTestId('wa-find').click();
    await expect(page.getByTestId('wa-summary')).toContainText('Found 2 upcoming');
    await expect(page.getByTestId('wa-import')).toContainText(/Nothing new|already|0/i);
    await page.keyboard.press('Escape');
    await page.locator('#wa-import-backdrop, .wa-backdrop').evaluateAll(els => els.forEach(e => e.remove()));

    // Set a different time, then clear it back to date-only, then reload
    await page.evaluate((id) => (window as any).showAddTaskModal(id), t.id);
    await page.getByTestId('task-due-time').fill('16:30');
    await page.getByTestId('task-save').click();
    await expect.poll(async () => (await dbmsTask(page))?.startTime).toBe('16:30');
    // Task details show the known due time (laptop sheet; the list row keeps its date only)
    await page.evaluate(() => { document.getElementById('cal-day-backdrop')?.remove(); (window as any).navigateTo('assignments'); });
    await page.locator('.tk-card').filter({ hasText: 'DBMS' }).locator('.assignment-body').click();
    // Laptops: the sheet beside the list; phones: the open row.
    const details = page.viewportSize()!.width >= 1280 ? page.getByTestId('task-pane') : page.locator('.tk-card').filter({ hasText: 'DBMS' });
    await expect(details).toContainText('4:30 PM');
    await page.evaluate((id) => (window as any).showAddTaskModal(id), t.id);
    await page.getByTestId('task-due-time').fill('');
    await page.getByTestId('task-save').click();
    await expect.poll(async () => 'startTime' in ((await dbmsTask(page)) || { startTime: 1 })).toBe(false);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof (window as any).calSelectDate === 'function');
    t = await dbmsTask(page);
    expect(t.dueDate).toBe('2026-12-17');
    expect(t.startTime).toBeUndefined();
    expect(t.description).toContain('extended from 15 December 2026');
    const dateOnly = await openCalendarOn(page, '2026-12-17');
    await expect(dateOnly.locator('.cal-item-time')).toHaveText('Any time');
    await dateOnly.click();
    await expect(page.getByTestId('task-due-time')).toHaveValue('');
  });
});

test('offline review keeps qualifications and recognises the previous long title', async ({ page, context }) => {
  const previous = 'Please submit the OS lab journal by 25 October 2026';
  await page.addInitScript(title => {
    localStorage.setItem('cos_custom_tasks', JSON.stringify([{
      id: 'old', title, dueDate: '2026-10-25', subject: 'OS', status: 'pending', taskType: 'assignment',
    }]));
  }, previous);
  await openTasks(page);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await page.evaluate(() => (window as any).showWhatsAppImport());
  const qualified = 'Do not submit the DBMS assignment by 26 October 2026';
  await page.getByTestId('wa-paste').fill([previous, qualified, 'Please submit the CN report by 27 October 2026'].join('\n'));
  await page.getByTestId('wa-find').click();
  await expect(page.locator('.wa-title')).toHaveText(['OS lab journal', qualified, 'CN report']);
  await expect(page.locator('.wa-row').filter({ hasText: 'OS lab journal' }).locator('.wa-dup')).toBeVisible();
  expect(await savedTasks(page)).toBe(1);
});

test('a shorter title is offered only when the rest is just the deadline', async ({ page }) => {
  await openTasks(page);
  await page.evaluate(() => (window as any).showWhatsAppImport());
  const withdrawn = 'DBMS assignment due 25 October 2026 has been withdrawn';
  const byHand = 'Submit DBMS assignment by hand and CN report by 26 October 2026';
  await page.getByTestId('wa-paste').fill([withdrawn, byHand, 'Submit the OS lab journal by 27 October 2026'].join('\n\n'));
  await page.getByTestId('wa-find').click();
  await expect(page.locator('.wa-title')).toHaveText([withdrawn, byHand, 'OS lab journal']);
  expect(await savedTasks(page)).toBe(0);
});

// Release review (17 Dec 2026): what starts ticked when a later message cancels,
// re-times or extends an earlier one. Only the live deadline may be ticked.
test.describe('later messages that change an earlier deadline', () => {
  const at = (hm: string, msg: string) => `17/12/26, ${hm} - Prof. Kulkarni: ${msg}`;
  const review = async (page: Page, chat: string[]) => {
    await page.clock.setFixedTime(new Date('2026-12-17T10:00:00+05:30'));
    await page.addInitScript(() => {
      localStorage.setItem('cos_onboarding_dismissed', 'true');
      localStorage.setItem('cos_onboarding_done', '1');
    });
    await page.goto('/#assignments', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof (window as any).showWhatsAppImport === 'function');
    await page.evaluate(() => (window as any).showWhatsAppImport());
    await page.getByTestId('wa-paste').fill(chat.join('\n'));
    await page.getByTestId('wa-find').click();
    await expect(page.locator('.wa-row')).toHaveCount(2);
  };

  test('a cancelled quiz leaves nothing ticked', async ({ page }) => {
    await review(page, [at('9:00 am', 'DBMS quiz on 21/12'), at('1:00 pm', 'DBMS quiz on 21/12 cancelled')]);
    await expect(page.locator('.wa-check input:checked')).toHaveCount(0);
    await expect(page.locator('.wa-row').filter({ hasText: 'Cancelled' })).toHaveCount(2);
    await expect(page.getByTestId('wa-import')).toBeDisabled();
  });

  test('a new time the same day ticks only the new time', async ({ page }) => {
    await review(page, [at('9:00 am', 'DBMS assignment due 21/12 at 13:00'), at('1:00 pm', 'DBMS assignment moved to 21/12 at 15:00')]);
    const [before, after] = [page.locator('.wa-row').nth(0), page.locator('.wa-row').nth(1)];
    await expect(before.locator('.wa-time')).toHaveText('by 1:00 PM');
    await expect(before).toContainText('Moved to 3:00 PM');
    await expect(before.locator('.wa-check input')).not.toBeChecked();
    await expect(after.locator('.wa-time')).toHaveText('by 3:00 PM');
    await expect(after.locator('.wa-check input')).toBeChecked();
    await expect(page.getByTestId('wa-import')).toHaveText('Import 1 task');
  });

  test('"Check which deadline moved" starts unticked but can still be ticked', async ({ page }) => {
    await review(page, [at('9:00 am', 'Computer Networks assignment due 21/12'), at('1:00 pm', 'CN assignment extended to 24/12')]);
    const change = page.locator('.wa-row').filter({ hasText: 'Check which deadline moved' });
    await expect(change).toHaveCount(1);
    await expect(page.locator('.wa-check input:checked')).toHaveCount(0);
    await change.locator('.wa-check input').check();
    await expect(page.getByTestId('wa-import')).toHaveText('Import 1 task');
  });
});
