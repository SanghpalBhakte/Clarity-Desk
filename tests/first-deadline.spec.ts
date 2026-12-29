import { test, expect } from '@playwright/test';
import { oldWelcomeFirst } from './helpers/old-welcome';

test.beforeEach(oldWelcomeFirst);

// A brand-new student types their first deadline on the welcome. They have no
// subjects yet, so the form must not block on Subject, the date words must not
// stay in the title, and Today must not mention classes they never added.
test('a new student\'s first deadline saves in one tap', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ob-due').fill('Lab report due Friday');
  await page.locator('#onboarding-backdrop').getByRole('button', { name: 'Review deadline' }).click();
  const form = page.getByTestId('add-task-modal');
  await expect(form).toBeVisible();
  await expect(page.getByTestId('task-subject')).toHaveValue('General|||GEN');
  await expect(page.getByTestId('task-title')).toHaveValue('Lab report');
  await form.getByRole('button', { name: 'Add to Today' }).click();
  await expect(form).toHaveCount(0);
  await expect(page.locator('.toast-line1')).toHaveText(/^Lab report added, due \d{1,2} \w+ \d{4}$/);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]'));
  expect(stored.map((t: { title: string }) => t.title)).toContain('Lab report');
  await expect(page.locator('#page-dashboard')).not.toContainText('Classes done');
});

test('first review keeps dates visible and keyboard users can reach optional fields', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.locator('#ob-due').fill('Essay Friday at 5 PM');
  await page.locator('#ob-due').press('Enter');
  const review = page.getByRole('dialog', { name: 'Review deadline' });
  await expect(review).toBeVisible({ timeout: 3000 });
  await expect(review.locator('#task-title')).toBeFocused();
  for (const id of ['task-due', 'task-due-time', 'task-no-deadline']) {
    await expect(review.locator('#' + id)).toBeVisible();
  }
  const extras = review.locator('#task-subject, #task-step, .wa-modal-link');
  await expect(extras).toHaveCount(3);
  for (const field of await extras.all()) await expect(field).toBeHidden();
  const summary = review.getByText('Subject, first step and more', { exact: true });
  await review.locator('#task-no-deadline').focus();
  await page.keyboard.press('Tab');
  await expect(summary).toBeFocused();
  await page.keyboard.press('Enter');
  for (const field of await extras.all()) await expect(field).toBeVisible();
  expect(await review.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await review.locator('#task-subject').selectOption('');
  await summary.click();
  await review.getByRole('button', { name: 'Add to Today' }).click();
  await expect(review.locator('#task-subject')).toBeFocused();
  await expect(review.getByText('Pick a subject or category')).toBeVisible();
});

test('a written deadline time reaches review and survives saving', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ob-due').fill('DEMP assignment Friday at 5 PM');
  await page.locator('.ob-add-btn').click();
  const time = page.getByTestId('task-due-time');
  await expect(time).toHaveValue('17:00', { timeout: 3000 });
  await expect(page.getByTestId('task-title')).toHaveValue('DEMP assignment');
  const date = await page.getByTestId('task-due').inputValue();
  const tasks = () => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]'));
  expect(await tasks()).toEqual([]);
  await page.getByTestId('task-save').click();
  await expect(page.locator('.toast-line1')).toHaveText(/^DEMP assignment added, due .+ at 5:00 PM$/, { timeout: 3000 });
  await expect(page.locator('.toast-line2')).toBeVisible();
  await expect.poll(tasks).toEqual([expect.objectContaining({
    title: 'DEMP assignment', startTime: '17:00', dueDate: date
  })]);
});

for (const text of ['DEMP assignment due Monday 4 January 2027 at 5 PM', 'DEMP assignment at 5 PM on Monday 4 January 2027']) {
  test('a weekday beside the date keeps the time: ' + text, async ({ page }) => {
    await page.clock.setFixedTime(new Date('2026-12-24T18:00:00'));
    await page.goto('/');
    await page.locator('#ob-due').fill(text);
    await expect(page.locator('#ob-read')).toContainText('Due Monday 4 Jan');
    await page.locator('.ob-add-btn').click();
    await expect(page.getByTestId('task-due-time')).toHaveValue('17:00');
    await expect(page.getByTestId('task-due')).toHaveValue('2027-01-04');
    await expect(page.getByTestId('task-title')).toHaveValue('DEMP assignment');
    await page.getByTestId('task-save').click();
    await expect(page.getByTestId('add-task-modal')).toHaveCount(0);
    await page.reload();
    expect(await page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks)))
      .toEqual([expect.objectContaining({ title: 'DEMP assignment', dueDate: '2027-01-04', startTime: '17:00' })]);
  });
}

test('a weekday that is not that date asks which one', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-24T18:00:00'));
  await page.goto('/');
  await page.locator('#ob-due').fill('Essay Tuesday 28 December at 5 PM');
  await expect(page.locator('#ob-read')).toContainText('28 Dec is not a Tuesday');
  await page.locator('.ob-add-btn').click();
  await expect(page.locator('#task-due-guess')).toContainText('28 Dec is not a Tuesday');
  await expect(page.getByTestId('task-due')).toHaveValue('');
});

test('a time range is left for the student to interpret', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ob-due').fill('Lab Friday 2 PM to 5 PM');
  await page.locator('.ob-add-btn').click();
  await expect(page.getByTestId('task-due-time')).toHaveValue('');
  await expect(page.getByTestId('task-title')).toHaveValue('Lab 2 PM to 5 PM');
});

test('missing dates require a choice and ongoing work survives reload on Today', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ob-due').fill('Math assignment');
  await page.locator('.ob-add-btn').click();
  const due = page.getByTestId('task-due');
  await expect(due).toHaveValue('', { timeout: 3000 });
  await page.getByTestId('task-save').click();
  await expect(due).toHaveAttribute('aria-invalid', 'true');
  expect(await page.evaluate(() => localStorage.getItem('cos_custom_tasks'))).toBeNull();
  await page.locator('#task-no-deadline').check();
  await expect(due).not.toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('#task-due-guess')).toBeHidden();
  await page.getByTestId('task-save').click();
  await expect(page.locator('.toast-line1')).toHaveText('Math assignment added · no deadline');
  await expect(page.getByTestId('add-task-modal')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#page-dashboard')).toContainText('Math assignment');
  await expect(page.locator('#page-dashboard')).toContainText('Ongoing');
  expect(await page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks)[0]))
    .toMatchObject({ title: 'Math assignment', noDeadline: true, dueDate: '' });
});

test('ambiguous dates are explained before review and only the chosen date saves', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('#ob-due');
  await input.fill('Essay');
  await expect(page.locator('#ob-read')).toContainText('No day');
  await input.fill('Essay 04/05/2030 at 5 PM');
  await expect(page.locator('#ob-read')).toContainText('4 May or 5 Apr', { timeout: 3000 });
  await page.locator('.ob-add-btn').click();
  const due = page.getByTestId('task-due');
  await expect(due).toHaveValue('');
  await expect(page.locator('#task-due-guess')).toContainText('4 May or 5 Apr');
  await due.fill('2030-04-05');
  await page.getByTestId('task-save').click();
  await expect(page.getByTestId('add-task-modal')).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(localStorage.cos_custom_tasks)[0]))
    .toMatchObject({ title: 'Essay', dueDate: '2030-04-05', startTime: '17:00' });
});

test('refresh preserves a first deadline and its edits without saving or duplicating it', async ({ page }) => {
  await page.goto('/');
  const input = page.locator('#ob-due');
  await input.fill('Essay tomorrow at 5 PM');
  await page.reload();
  await expect(input).toHaveValue('Essay tomorrow at 5 PM', { timeout: 3000 });
  await page.locator('.ob-add-btn').click();
  await page.locator('#task-title').fill('Revised essay');
  await page.locator('#task-due').fill('2030-06-12');
  await page.locator('#task-due-time').fill('16:15');
  await page.locator('.task-more-summary').click();
  await page.locator('#task-step').fill('Read chapter 1');
  await page.locator('#task-desc').fill('Include sources');
  await page.reload();
  await expect(page.getByRole('dialog', { name: 'Review deadline' })).toBeVisible();
  await expect(page.locator('#task-title')).toHaveValue('Revised essay');
  await expect(page.locator('#task-step')).toHaveValue('Read chapter 1');
  await expect(page.locator('#task-due')).toHaveValue('2030-06-12');
  await expect(page.locator('#task-due-time')).toHaveValue('16:15');
  await expect(page.locator('#task-desc')).toBeVisible();
  await expect(page.locator('#task-desc')).toHaveValue('Include sources');
  const tasks = () => page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]'));
  expect(await tasks()).toEqual([]);
  await page.getByTestId('task-save').click();
  await expect(page.locator('.toast-line1')).toHaveText('Revised essay added, due 12 Jun 2030 at 4:15 PM');
  await expect(page.getByTestId('add-task-modal')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#page-dashboard')).toBeVisible();
  await expect(page.locator('#task-title,#ob-due')).toHaveCount(0);
  expect(await tasks()).toEqual([expect.objectContaining({
    title: 'Revised essay', dueDate: '2030-06-12', startTime: '16:15', description: 'Include sources'
  })]);
});

test('an interrupted undated review can be cancelled permanently', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ob-due').fill('Math assignment');
  await page.locator('.ob-add-btn').click();
  await page.locator('#task-no-deadline').check();
  await page.reload();
  await expect(page.locator('#task-no-deadline')).toBeChecked({ timeout: 3000 });
  await expect(page.locator('#task-due')).toBeDisabled();
  await page.locator('#task-no-deadline').uncheck();
  await expect(page.locator('#task-due')).toHaveValue('');
  await expect(page.locator('#task-due-guess')).toBeVisible();
  await page.getByTestId('add-task-modal').getByText('Cancel', { exact: true }).click();
  await page.reload();
  await expect(page.locator('#page-dashboard')).toBeVisible();
  await expect(page.locator('#task-title,#ob-due')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('cos_custom_tasks'))).toBeNull();
});

test('drafts stay in one tab and yield to an existing desk', async ({ page, context }) => {
  await page.goto('/?ref=class');
  await page.locator('#ob-due').fill('Private draft');
  await page.locator('.ob-add-btn').click();
  await expect(page.locator('#task-title')).toHaveValue('Private draft');
  await page.reload();
  await expect(page.locator('#task-title')).toHaveValue('Private draft');
  const other = await context.newPage();
  await other.goto('/');
  await expect(other.locator('#page-dashboard')).toBeVisible();
  await expect(other.locator('#task-title')).toHaveCount(0);
  await other.evaluate(() => localStorage.setItem('cos_profile', JSON.stringify({ name: 'Asha' })));
  await page.reload();
  await expect(page.locator('#page-dashboard')).toBeVisible();
  await expect(page.locator('#task-title,#ob-due')).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem('cos_first_deadline_draft_v1'))).toBeNull();
});

test('Escape discards a restored review and ordinary task forms stay out of recovery', async ({ page }) => {
  await page.goto('/');
  await page.locator('#ob-due').fill('Essay 04/05/2030');
  await page.locator('.ob-add-btn').click();
  await expect(page.locator('#task-due-guess')).toBeVisible();
  await page.reload();
  await expect(page.locator('#task-due-guess')).toContainText('4 May or 5 Apr');
  await page.keyboard.press('Escape');
  await expect(page.locator('#task-title')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#page-dashboard')).toBeVisible();
  await expect(page.locator('#task-title')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tasks', exact: true }).first().click();
  const bar = page.getByRole('textbox', { name: 'Type a task and press Enter' });
  await bar.fill('Ordinary task');
  await bar.press('Enter');
  await expect(page.locator('#task-title')).toHaveValue('Ordinary task');
  const form = page.getByRole('dialog', { name: 'Add Task' });
  await expect(form.getByRole('button', { name: 'Add Task' })).toBeVisible();
  await expect(form.locator('#task-subject')).toBeVisible();
  await expect(form.locator('#task-step')).toBeVisible();
  await expect(form.locator('.wa-modal-link')).toBeVisible();
  await page.reload();
  await expect(page.locator('#task-title')).toHaveCount(0);
});
