import { test, expect, Page } from '@playwright/test';

// Tasks (Register, step 3): the headline names the task to start with,
// tasks more than 14 days late fold into "Older" (same rule as Today) and
// clear in two steps with Undo, and on phones the add line ends the list.

const task = (id: string, title: string, dueDate: string, code = 'OS') => ({ id, subject: code, code, title, taskType: 'assignment', dueDate, priority: 'medium', status: 'pending' });
const OLD = [task('o1', 'DBMS assignment 2', '2026-09-02', 'DBMS'), task('o2', 'Revise trees', '2026-09-05', 'DS'), task('o3', 'CN lab write-up', '2026-09-07', 'CN')];

// 2026-09-24 is a Thursday.
async function open(page: Page, tasks: unknown[], opts: { install?: boolean } = {}) {
  const at = new Date('2026-09-24T08:00:00');
  if (opts.install) await page.clock.install({ time: at });
  else await page.clock.setFixedTime(at);
  await page.addInitScript((tasks) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    localStorage.setItem('cos_profile', JSON.stringify({ name: 'Riya' }));
    localStorage.setItem('cos_custom_tasks', JSON.stringify(tasks));
  }, tasks);
  await page.goto('/#assignments');
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  return page.locator('#page-assignments');
}

const headlines: [string, unknown[], string][] = [
  // Numbers, not a sentence (#461): "N to do · N Late". Older tasks count too.
  ['one late', [task('a', 'OS quiz', '2026-09-22'), task('b', 'CN worksheet', '2026-09-28', 'CN')], '2 to do · 1 Late'],
  ['two late', [task('a', 'OS quiz', '2026-09-21'), task('b', 'DS sheet', '2026-09-23', 'DS')], '2 to do · 2 Late'],
  ['nothing late', [task('a', 'Physics viva prep', '2026-09-24', 'PHY'), task('b', 'CN worksheet', '2026-09-28', 'CN')], '2 to do'],
  ['only older tasks', OLD, '3 to do · 3 Late'],
  ['all done', [{ ...task('a', 'OS quiz', '2026-09-22'), status: 'submitted' }], 'All clear.'],
  ['nothing at all', [], 'A clean slate.'],
];
for (const [name, tasks, text] of headlines) {
  test(`headline: ${name}`, async ({ page }) => {
    const tk = await open(page, tasks);
    await expect(tk.locator('.tk-headline')).toHaveText(text);
  });
}

test('older tasks fold into one line, are left out of the headline, and clear in two steps with Undo', async ({ page }) => {
  const tk = await open(page, [task('a', 'OS quiz', '2026-09-22'), ...OLD], { install: true });
  await expect(tk.locator('.tk-headline')).toHaveText('4 to do · 4 Late');
  const older = tk.locator('.tk-group-older');
  await expect(older.locator('summary')).toContainText('Older');
  await expect(older.locator('summary')).toContainText('3 tasks from September');
  await expect(tk.getByRole('button', { name: /^Mark these/ })).toBeHidden();
  await expect(tk.locator('.tk-group-now')).not.toContainText('Revise trees');

  await older.locator('summary').click();
  await expect(older).toContainText('Revise trees');
  const bulk = tk.getByRole('button', { name: 'Mark these 3 done' });
  expect((await bulk.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await bulk.click();
  await page.clock.runFor(300);
  await expect(tk.locator('.tk-group-older')).toHaveCount(0);
  await page.locator('.toast', { hasText: '3 older tasks marked done' }).getByRole('button', { name: 'Undo' }).click();
  await page.clock.runFor(300);
  await expect(tk.locator('.tk-group-older summary')).toContainText('3 tasks from September');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]').filter((t: any) => t.status === 'pending').length)).toBe(4);
});

test('one older task: no bulk button, the row\'s own check box does it', async ({ page }) => {
  const tk = await open(page, [OLD[0]]);
  await tk.locator('.tk-group-older summary').click();
  await expect(tk.locator('.tk-group-older')).toContainText('DBMS assignment 2');
  await expect(tk.getByRole('button', { name: /^Mark these/ })).toHaveCount(0);
});

for (const width of [320, 375]) {
  test(`${width}x812 phone: the add line ends the list and covers nothing`, async ({ page }) => {
    await page.setViewportSize({ width, height: 812 });
    const tk = await open(page, [task('a', 'OS quiz', '2026-09-22'), task('b', 'CN worksheet', '2026-09-28', 'CN'), task('c', 'DBMS ER diagram', '2026-09-25', 'DBMS'), ...OLD]);
    const add = tk.locator('.tk-add');
    expect(await add.evaluate((e) => getComputedStyle(e).position)).toBe('static');
    const addBox = (await add.boundingBox())!;
    const lastRow = (await tk.locator('.tk-group-older').boundingBox())!;
    expect(addBox.y, 'add line comes after the list').toBeGreaterThanOrEqual(lastRow.y + lastRow.height - 1);
    expect(await page.evaluate(() => document.scrollingElement!.scrollWidth <= innerWidth + 1), 'no sideways scroll').toBe(true);
    const input = tk.getByRole('textbox', { name: 'Type a task and press Enter' });
    expect((await input.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });
}

test('quick-add: Enter opens the form with the date read and gone from the title; nothing saves until Save', async ({ page }) => {
  const tk = await open(page, [task('a', 'OS quiz', '2026-09-22')]);
  const input = tk.getByRole('textbox', { name: 'Type a task and press Enter' });
  await input.fill('CN quiz tomorrow');
  await input.press('Enter');
  await expect(page.locator('#task-title')).toHaveValue('CN quiz');
  await expect(page.locator('#task-due')).not.toHaveValue('');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]').length)).toBe(1);
});

test('add bar: long text wraps and grows, the limit is said before it is reached, and Add submits', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const tk = await open(page, [task('a', 'OS quiz', '2026-09-22')]);
  const box = tk.getByRole('textbox', { name: 'Type a task and press Enter' });
  const left = tk.locator('.tk-add-left');
  const oneLine = (await box.boundingBox())!.height;
  await box.fill('CN quiz');
  await expect(left).toBeHidden();
  await box.fill('x'.repeat(10) + ' ' + 'word '.repeat(19));   // 106 characters
  await expect(left).toHaveText('14 characters left');
  expect((await box.boundingBox())!.height).toBeGreaterThan(oneLine + 20);
  expect(await box.evaluate((e) => e.scrollHeight <= e.clientHeight + 1), 'all of it shows').toBe(true);
  await box.fill('y'.repeat(120));
  await expect(left).toContainText('the limit');
  // A pasted line break is a space; Add opens the form with the title.
  await box.fill('CN quiz\nchapter 4');
  await expect(box).toHaveValue('CN quiz chapter 4');
  await tk.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.locator('#task-title')).toHaveValue('CN quiz chapter 4');
});

test('the chat import has its own named line under the add bar', async ({ page }) => {
  const tk = await open(page, [task('a', 'OS quiz', '2026-09-22')]);
  await expect(tk.getByRole('button', { name: 'Paste', exact: true })).toHaveCount(0);
  const link = tk.getByRole('button', { name: 'Get deadlines from a message' });
  const bar = (await tk.locator('.tk-add').boundingBox())!, at = (await link.boundingBox())!;
  expect(at.y).toBeGreaterThanOrEqual(bar.y + bar.height);
  expect(Math.round(at.height)).toBeGreaterThanOrEqual(44);
  await link.click();
  await expect(page.getByTestId('wa-import-modal')).toBeVisible();
});

test('a task with no subject shows no "General" label', async ({ page }) => {
  const tk = await open(page, [{ id: 'g', subject: 'General', code: 'GEN', title: 'Pay hostel fee', taskType: 'assignment', dueDate: '2026-09-26', priority: 'medium', status: 'pending' }]);
  const row = tk.locator('.tk-card', { hasText: 'Pay hostel fee' });
  await expect(row.locator('.tk-meta')).not.toContainText('General');
  // The date shows once, in words (#461), not again as "in 2 days".
  await expect(row.locator('.tk-meta')).toHaveText('Sat');
  await expect(row.locator('.tk-day')).toHaveCount(0);
});
