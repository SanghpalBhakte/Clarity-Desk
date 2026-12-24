import { test, expect, Page, Route } from '@playwright/test';

// Today for a student coming back: the day leads, every task past its date
// waits in one "N Late" line (nothing closed or deleted until the student
// picks), and attendance shows once, in its own section.

const cls = (subject: string, code: string, time: string, end: string) => ({ subject, code, time, end, type: 'lecture', batches: [] });
const DAY = [cls('Data Structures', 'DS', '09:00', '10:00'), cls('DBMS', 'DBMS', '11:00', '12:00')];
const TT = { 0: DAY, 1: DAY, 2: DAY, 3: DAY, 4: DAY, 5: DAY, 6: DAY };
const task = (id: string, title: string, dueDate: string) => ({ id, subject: 'General', title, taskType: 'assignment', dueDate, priority: 'medium', status: 'pending' });
const TASKS = [
  task('old-1', 'DBMS assignment', '2026-08-01'),
  task('old-2', 'Revise trees', '2026-08-05'),
  task('late-1', 'OS quiz', '2026-09-22'),
  task('soon-1', 'CN worksheet', '2026-09-26'),
];

async function seed(page: Page, extra: Record<string, unknown> = {}, realClock = false) {
  // A faked clock holds the page's re-render after a tap, so tap tests use the real one.
  if (!realClock) await page.clock.setFixedTime(new Date('2026-09-24T07:00:00'));
  await page.addInitScript((extra) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    for (const [k, v] of Object.entries(extra)) localStorage.setItem(k, JSON.stringify(v));
  }, { cos_profile: { name: 'Riya' }, cos_custom_timetable: TT, cos_notified_history: { onb_tt_day: '2026-09-20' }, ...extra });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).toggleStaleTasks === 'function');
}

const statusOf = (page: Page, id: string) => page.evaluate((id) =>
  (JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]').find((t: any) => t.id === id) || {}).status, id);

test('late tasks fold into one line; the day and the next due task lead', async ({ page }) => {
  await seed(page, { cos_custom_tasks: TASKS });
  const today = page.locator('#page-dashboard');
  await expect(today.locator('.desk-greeting')).toHaveText('1 task slipped. Pick a new day or mark it done.');
  await expect(today.locator('.task-ledger-item')).toHaveCount(1);
  await expect(today.locator('.task-ledger-item').first()).toContainText('CN worksheet');
  await expect(today.locator('.stale-what')).toHaveText('3 Late');
  // The late ones are named on one line on a laptop (a phone keeps the count), not listed as rows.
  await expect(today.locator('.stale-names')).toContainText('DBMS assignment');
  await expect(today.locator('.task-ledger-item', { hasText: 'DBMS assignment' })).toHaveCount(0);
  const phone = (page.viewportSize()?.width || 0) < 768;
  expect(await today.locator('.stale-names').evaluate((e, phone) => e.getClientRects().length === (phone ? 0 : 1) && e.clientHeight < 40, phone)).toBe(true);
  await expect(today).not.toContainText(/\d{2,} days overdue/);
  await expect(today.locator('.stale-list')).toBeHidden();
});

test('with only older tasks late, the card leads with the day', async ({ page }) => {
  await seed(page, { cos_custom_tasks: TASKS.filter((t) => t.id !== 'late-1') });
  await expect(page.locator('#page-dashboard .desk-greeting')).toHaveText('');
  await expect(page.locator('#page-dashboard .c2-card .front')).toContainText('9:00 AM');
});

test('"Look through" lists late tasks; Done closes one, and "Mark these N done" only appears inside the open list, with Undo', async ({ page }) => {
  const inDays = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  await seed(page, { cos_custom_tasks: [task('old-1', 'DBMS assignment', inDays(-40)), task('old-2', 'Revise trees', inDays(-39)), task('old-3', 'Read chapter 4', inDays(-38)), task('soon-1', 'CN worksheet', inDays(2))] }, true);
  const today = page.locator('#page-dashboard');
  // Collapsed: no bulk action next to the summary. (Tasks only: after 6 PM Today also has the classes' "All 2 present".)
  await expect(today.getByRole('button', { name: /^Mark (all|these)\b.*\bdone/ })).toHaveCount(0);
  await today.getByRole('button', { name: 'Look through' }).click();
  const list = today.locator('#stale-list');
  await expect(list).toBeVisible();
  await expect(today.locator('.stale-toggle')).toHaveAttribute('aria-expanded', 'true');
  await expect(list.locator('.stale-row')).toHaveCount(3);
  await expect(list.locator('.stale-row').first()).toContainText('was due');
  // "General" is a filler subject, so the row leaves it out.
  await expect(list.locator('.stale-row').first()).not.toContainText('General');

  // A person's pace: renderPage skips a second render inside 50 ms (double-tap guard).
  const pause = () => page.waitForTimeout(120);
  await pause();
  await list.locator('.stale-row', { hasText: 'DBMS assignment' }).getByRole('button', { name: 'Done' }).click();
  // Closed; past 14 days, the existing rule also clears it from the list.
  expect(await statusOf(page, 'old-1')).not.toBe('pending');
  await expect(today.locator('.stale-line')).toContainText('2 Late');

  await pause();
  await today.getByRole('button', { name: 'Mark these 2 done' }).click();
  expect(await statusOf(page, 'old-2')).not.toBe('pending');
  expect(await statusOf(page, 'old-3')).not.toBe('pending');
  await expect(today.locator('.stale-tasks')).toHaveCount(0);
  await pause();
  await page.locator('.toast', { hasText: '2 late tasks marked done' }).getByRole('button', { name: 'Undo' }).click();
  expect(await statusOf(page, 'old-2')).toBe('pending');
  expect(await statusOf(page, 'old-3')).toBe('pending');
  await expect(today.locator('.stale-line')).toContainText('2 Late');
  // Undo brings a cleared task back whole.
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]').find((t: any) => t.id === 'old-2')?.title)).toBe('Revise trees');
});

test('attendance shows once, in its own section, with no empty bar', async ({ page }) => {
  await seed(page, { cos_custom_tasks: [] });
  const today = page.locator('#page-dashboard');
  await expect(today.getByText('Want your attendance %?')).toHaveCount(1);
  await expect(today.locator('.dashboard-right-panel > .dashboard-panel:first-child')).toContainText('Want your attendance %?');
  await expect(today.locator('.dashboard-right-panel > .dashboard-panel:first-child .att-gauge')).toHaveCount(0);
  await expect(today.locator('.dashboard-right-panel > .dashboard-panel:first-child').getByRole('button', { name: 'Add counts' })).toBeVisible();
});

test('phone: the first class and its time are on the first screen', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await seed(page, { cos_custom_tasks: TASKS });
  const first = page.locator('#page-dashboard .c2-row:not(.t)').first();
  await expect(first).toBeVisible();
  const box = (await first.boundingBox())!;
  expect(box.y + box.height).toBeLessThan(812 - 64);   // above the tab bar
});

async function checkPhoneControls(page: Page, selector: string) {
  const controls = page.locator(selector);
  expect(await controls.count()).toBeGreaterThan(0);
  expect(await controls.evaluateAll(els => els.every(el => {
    const r = el.getBoundingClientRect();
    return r.height >= 44 && r.width >= 44 && r.left >= 0 && r.right <= innerWidth;
  }))).toBe(true);
}

test('Tomorrow moves one or all pending personal late tasks with Undo', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  const day = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  };
  const shared = task('shared', 'Class work', day(-1));
  await page.route('**/data.js*', async route => {
    const response = await route.fetch();
    await route.fulfill({ response, body: (await response.text()).replace('export const ASSIGNMENTS = [];', 'export const ASSIGNMENTS = ' + JSON.stringify([shared]) + ';') });
  });
  const tasks = [task('a', 'Long assignment with a readable title', day(-5)), task('b', 'Quiz', day(-2)),
    { ...task('c', 'Done already', day(-1)), status: 'submitted' }, task('d', 'Later', day(4))];
  await seed(page, { cos_custom_tasks: tasks }, true);
  const read = () => page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks).map((t: any) => [t.id, t.dueDate, t.status]));
  const original = tasks.map(t => [t.id, t.dueDate, t.status]);
  const late = page.locator('#page-dashboard .stale-tasks');
  await late.locator('.stale-toggle').click();
  await expect(late.locator('.stale-row', { hasText: 'Class work' })).toHaveCount(1);
  await expect(late.getByText('Tomorrow', { exact: true })).toHaveCount(2);
  const picker = late.locator('input[type=date]').first();
  await picker.evaluate(el => Object.defineProperty(el, 'showPicker', { value: undefined }));
  await late.getByRole('button', { name: 'Move', exact: true }).first().click();
  await expect(picker).toBeFocused();
  await checkPhoneControls(page, '.stale-tasks button, .stale-tasks input.is-shown');
  for (const bulk of [false, true]) {
    await page.waitForTimeout(120); // renderPage double-tap guard
    if (bulk) await late.getByText('Move these 2 to tomorrow').click();
    else await late.getByText('Tomorrow', { exact: true }).first().click();
    expect(await read()).toEqual(original.map(([id, date, status]) => [id, id === 'a' || (bulk && id === 'b') ? day(1) : date, status]));
    await expect(late.locator('.stale-what')).toHaveText(bulk ? '1 Late' : '2 Late');
    await page.waitForTimeout(120);
    await page.locator('.toast', { hasText: 'moved to tomorrow' }).getByRole('button', { name: 'Undo' }).click();
    expect(await read()).toEqual(original);
    await expect(late.locator('.stale-what')).toHaveText('3 Late');
  }

  // Quick Add holds the dashboard refresh while the student chooses a date.
  await late.locator('.stale-toggle').click();
  await expect(picker).toBeAttached();
  const input = page.locator('#quick-add-input:visible').first();
  await input.fill('Finish DBMS assignment');
  await input.press('Enter');
  await expect(page.locator('#quick-add-date')).toBeVisible();
  await picker.evaluate((el: HTMLInputElement, date) => {
    el.value = date;
    el.dispatchEvent(new Event('change'));
  }, day(7));
  await late.getByText('Tomorrow', { exact: true }).first().click();
  await late.getByText('Move these 2 to tomorrow').click();
  expect(await read()).toEqual(original.map(([id, date, status]) => [id, id === 'a' ? day(7) : id === 'b' ? day(1) : date, status]));
});

for (const [choice, due] of Object.entries({ Today: '2026-09-24', Tomorrow: '2026-09-25', 'No date': '', Save: '2026-10-12', Cancel: null })) {
  test('Quick Add without a detected date · ' + choice, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await seed(page, { cos_custom_tasks: [] });
    const input = page.locator('#quick-add-input:visible').first();
    await input.fill('Finish DBMS assignment');
    await expect(page.locator('#today-read')).toContainText('No day found · press Add for Today, Tomorrow, or No date.');
    await input.press('Enter');
    const prompt = page.locator('#quick-add-container');
    await expect(prompt.getByText('No date')).toBeFocused();
    await checkPhoneControls(page, '#quick-add-container :is(button,input)');
    if (choice === 'Save' || choice === 'No date') await prompt.locator('input').fill('2026-10-12');
    await prompt.getByRole('button', { name: choice, exact: true }).click();
    await expect(prompt).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks));
    if (due === null) {
      expect(saved).toEqual([]);
      await expect(input).toHaveValue('Finish DBMS assignment');
    } else {
      expect(saved).toMatchObject([{ title: 'Finish DBMS assignment', dueDate: due, noDeadline: !due }]);
    }
  });
}

// The clock in seed() is Thursday 24 September 2026.
const addOnToday = async (page: Page, text: string) => {
  await seed(page, { cos_custom_tasks: [] });
  const input = page.locator('#quick-add-input:visible').first();
  await input.fill(text);
  return input;
};
const savedTasks = (page: Page) => page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks));

for (const [text, tile, dueDate, startTime] of [
  ['DBMS sheet Monday 5 October at 5 PM', 'Due Monday 5 Oct', '2026-10-05', '17:00'],
  ['DBMS sheet 15th March', 'Due Monday 15 Mar', '2027-03-15', undefined],
  ['DBMS sheet 28 September', 'Due Monday 28 Sep', '2026-09-28', undefined],
  ['DBMS sheet at 5 PM on Friday', 'Due Friday 25 Sep', '2026-09-25', '17:00'],
  ['DBMS sheet next week', 'Due Thursday 1 Oct', '2026-10-01', undefined],
] as const) {
  test('Quick Add saves the day and time written: ' + text, async ({ page }) => {
    const input = await addOnToday(page, text);
    await expect(page.locator('#today-read')).toContainText(tile);
    await input.press('Enter');
    await expect(page.locator('.toast-line1')).toHaveText(startTime ? / at 5:00 PM$/ : / \d{4}$/);
    const tasks = await savedTasks(page);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ title: text, dueDate });
    expect(tasks[0].startTime).toBe(startTime);
    await expect(input).toHaveValue('');
  });
}

for (const [text, says] of [['Essay 04/05/2030 at 5 PM', '4 May or 5 Apr'], ['Essay Tuesday 28 September', '28 Sept is not a Tuesday'], ['Essay 1 September', 'has passed']]) {
  test('Quick Add asks instead of guessing: ' + text, async ({ page }) => {
    const input = await addOnToday(page, text);
    await expect(page.locator('#today-read')).toContainText(says);
    await input.press('Enter');
    const prompt = page.locator('#quick-add-container');
    await expect(prompt).toContainText(says);
    expect(await savedTasks(page)).toEqual([]);
    await prompt.locator('input').fill('2030-05-04');
    await prompt.getByRole('button', { name: 'Save', exact: true }).click();
    const [saved] = await savedTasks(page);
    expect(saved.dueDate).toBe('2030-05-04');
    expect(saved.startTime).toBe(text.includes('5 PM') ? '17:00' : undefined);
  });
}

test('Quick Add: two quick Enters save one task', async ({ page }) => {
  await addOnToday(page, 'DBMS sheet Friday');
  await page.evaluate(() => Promise.all([(window as any).handleQuickAdd(), (window as any).handleQuickAdd()]));
  expect(await savedTasks(page)).toHaveLength(1);
});

test.describe('without the saved copy of the app', () => {
  test.use({ serviceWorkers: 'block' }); // else it still serves the date reader
  for (const [how, block] of [['cannot load', (r: Route) => r.abort()], ['never answers', () => {}]] as const) test('Quick Add asks for the day when the date reader ' + how, async ({ page }) => {
    await page.route('**/deadline-import.js*', block);
    const input = await addOnToday(page, 'DBMS sheet Friday');
    await input.press('Enter');
    await expect(page.locator('#quick-add-date')).toBeVisible();
    await expect(input).toHaveValue('DBMS sheet Friday');
    expect(await savedTasks(page)).toEqual([]);
  });

  for (const [text, day] of [['DBMS sheet Friday', '2026-09-25'], ['DBMS sheet', '2026-09-24']]) test('Quick Add keeps what is typed while the date reader loads: ' + text, async ({ page }) => {
    let arrive = () => {};
    const slow = new Promise<void>((r) => { arrive = r; });
    await page.route('**/deadline-import.js*', async (r) => { await slow; await r.continue(); });
    const input = await addOnToday(page, text);
    await input.press('Enter');
    await input.fill('OS journal');
    arrive();
    if (day === '2026-09-24') {
      const prompt = page.locator('#quick-add-container');
      await expect(prompt).toContainText('When is "DBMS sheet" due?');
      await expect(input, 'the prompt leaves the cursor where the student is typing').toBeFocused();
      await prompt.getByRole('button', { name: 'Today', exact: true }).click();
    }
    await expect(page.locator('.toast-line1')).toContainText('DBMS sheet');
    expect(await savedTasks(page)).toMatchObject([{ title: text, dueDate: day }]);
    await expect(input).toHaveValue('OS journal');
  });
});

test('Undo bulk Tomorrow keeps a later completion and a later date edit', async ({ page }) => {
  await seed(page, { cos_custom_tasks: TASKS.slice(0, 3) });
  await page.evaluate(() => {
    const w = window as any;
    w.resolveStaleTasks('today', 'tomorrow');
    w.resolveTask('old-1', { done: true });
    w.resolveTask('old-2', { dueDate: '2026-10-01' });
  });
  await page.locator('.toast', { hasText: '3 late tasks moved to tomorrow' }).getByRole('button', { name: 'Undo' }).click();
  const saved = await page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks));
  expect(saved).toMatchObject([
    { id: 'old-1', status: 'submitted', dueDate: '2026-08-01' },
    { id: 'old-2', status: 'pending', dueDate: '2026-10-01' },
    { id: 'late-1', status: 'pending', dueDate: '2026-09-22' },
  ]);
  await page.locator('.toast', { hasText: 'DBMS assignment' }).getByRole('button', { name: 'Undo' }).click();
  expect(await page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks)[0])).toMatchObject({
    status: 'pending', dueDate: '2026-08-01',
  });
});
