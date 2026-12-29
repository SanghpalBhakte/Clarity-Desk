import { test, expect, type Page } from '@playwright/test';

// Two classes typed without a code are both saved with the filler "SUB", so
// they share it (#620). Each subject must keep its own percentage, taps,
// line, vault section and tasks, and "Clean up desk" must not merge them.
// The rules themselves: tests/verify_shared_code.mjs.

const J = (v: unknown) => JSON.stringify(v);
const WED = 3;
const figures = (subjectName: string, present: number, absent: number) =>
  ({ subjectName, subjectCode: 'SUB', present, absent, leave: 0, notEntered: 0, totalSessions: 0, figuresUpTo: '2026-10-12', updatedAt: '2026-10-12T12:00:00Z' });
const task = (id: string, title: string, subject: string) =>
  ({ id, title, subject, code: 'SUB', status: 'pending', taskType: 'assignment', dueDate: '2026-10-16', isCustom: true, priority: 'medium' });

test.use({ timezoneId: 'Asia/Kolkata' });

async function open(page: Page, extra: Record<string, unknown> = {}) {
  await page.clock.install({ time: new Date('2026-10-14T12:30:00+05:30') });   // a Wednesday, after both classes
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string);
  }, {
    cos_onboarding_dismissed: 'true', cos_onboarding_done: '1',
    cos_notified_history: J({ onb_tt_day: '2026-10-01' }),
    cos_push_device: J({ prompted: true }),
    cos_att_v2_state: J({ mode: 'v2', decidedAt: '2026-10-01T00:00:00Z' }),
    cos_timetable_choice: J('custom'),
    cos_custom_timetable: J({ 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] }),
    ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, J(v)])),
  });
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).showTimetableEntryModal === 'function');
  for (const [subject, start, end] of [['Maths', '09:00', '10:00'], ['Physics', '10:00', '11:00']]) {
    await page.evaluate((d) => (window as any).showTimetableEntryModal(d, null), WED);
    const modal = page.locator('#tt-entry-modal-backdrop');
    await modal.locator('#tte-subject').fill(subject);
    await modal.locator('#tte-time').fill(start);
    await modal.locator('#tte-end').fill(end);
    await modal.getByRole('button', { name: 'Save Class' }).click();
    await expect(modal).toHaveCount(0);
  }
}
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);
const go = (page: Page, to: string) => page.evaluate((p) => (window as any).navigate(p), to);
async function subjectPage(page: Page, name: string) {
  await go(page, 'subjects');
  await page.evaluate((n) => (window as any).openSubjectHub(n), name);
  await expect(page.locator('.hub-tally:visible')).toBeVisible();
}
const FIGURES = { cos_attendance_baseline: { SUB: figures('Maths', 9, 1), Physics: figures('Physics', 5, 5) } };

const SECTIONS = [{ subject: 'Maths', code: 'SUB', resources: [{ url: 'https://example.com/m', label: 'Maths notes' }] }, { subject: 'Physics', code: 'SUB', resources: [] }];

test('each class sheet, and the message after marking, give that subject\'s own percentage', async ({ page }) => {
  await open(page, FIGURES);
  await go(page, 'dashboard');
  // A phone folds the day away once its classes are over.
  const row = (name: string) => page.getByRole('button', { name: new RegExp(`${name} — Not marked`) });
  await expect(row('Maths').or(page.getByRole('button', { name: 'One by one' })).first()).toBeVisible();
  if (!(await row('Maths').isVisible())) await page.getByRole('button', { name: 'One by one' }).click();
  for (const [name, before, after] of [['Maths', '90%', '90.9'], ['Physics', '50%', '54.5']]) {
    await row(name).click();
    const sheet = page.locator('.c2-sheet');
    await expect(sheet).toContainText(before);
    await sheet.getByRole('button', { name: /^Present/ }).click();
    const message = page.getByText(new RegExp(`^${name} · Present`)).first();
    await expect(message).toBeVisible();
    await expect(message).toContainText(after);
  }
});

test('Present +1 on Physics counts for Physics, and its Undo takes it back', async ({ page }) => {
  await open(page, FIGURES);
  await subjectPage(page, 'Physics');
  await expect(page.locator('.hub-tally:visible')).toContainText('5');
  await page.locator('.hub-mark-btn', { hasText: 'Present +1' }).click();
  expect(await stored(page, 'cos_attendance_live')).toEqual({ Physics: { present: 1, missed: 0, leave: 0 } });
  await expect(page.locator('.hub-tally:visible')).toContainText('6');
  await subjectPage(page, 'Maths');
  await expect(page.locator('.hub-tally:visible')).toContainText('9');
});

test('Subjects shows no duplicate warning; a clean-up and Restore previous desk give the same desk back', async ({ page }) => {
  await open(page, { ...FIGURES, cos_custom_tasks: [task('t1', 'Physics file', 'Physics')], cos_custom_links: SECTIONS,
    cos_attendance: { '2026-10-13': { SUB_0900: 'attended', SUB_1000: 'skipped' } }, cos_attendance_live: { Physics: { present: 1, missed: 0, leave: 0 } } });
  await go(page, 'subjects');
  await expect(page.getByText('Duplicate subject cards found')).toHaveCount(0);
  const KEYS = ['cos_custom_timetable', 'cos_attendance', 'cos_attendance_live', 'cos_mark_subjects'];
  const desk = () => page.evaluate((keys) => ({
    ...Object.fromEntries(keys.map((k) => [k, JSON.parse(localStorage.getItem(k) || '{}')])),
    figures: Object.entries(JSON.parse(localStorage.getItem('cos_attendance_baseline') || '{}')).map(([k, v]: any) => `${k} ${v.subjectName} ${v.present}/${v.absent}`),
    tasks: JSON.parse(localStorage.getItem('cos_custom_tasks') || '[]').map((t: any) => `${t.title}: ${t.subject}`),
    links: JSON.parse(localStorage.getItem('cos_custom_links') || '[]').map((l: any) => `${l.subject} ${l.code}`),
  }), KEYS);
  const before = await desk();
  await page.evaluate(() => { (window as any).showDeclutterDeskModal(); (window as any).proceedToDeclutterPreview(); });
  const preview = page.locator('.declutter-preview-dialog');
  await expect(preview).toContainText('Subjects you\'ll keep (2)');
  await expect(preview).toContainText('Maths');
  await expect(preview).toContainText('Physics');
  await expect(preview).not.toContainText('Not in your timetable');
  await preview.getByRole('button', { name: /Clean up/ }).click();
  const cleaned = await desk();
  expect([cleaned.figures, cleaned.tasks, cleaned.links]).toEqual([before.figures, before.tasks, before.links]);
  await page.evaluate(() => (window as any).showRestoreDeskModal());
  await page.locator('#restore-desk-backdrop').getByRole('button', { name: /Confirm/ }).click();
  await expect.poll(async () => J(await desk())).toBe(J(before));
});

test('Settings has a line for each subject, and Physics\'s line stays its own', async ({ page }) => {
  await open(page);
  await go(page, 'settings');
  await page.evaluate(() => (window as any).openSettingsRow?.('attendance'));
  const box = page.locator('.s-aim-subj');
  await expect(box).toHaveCount(2);
  expect(await box.evaluateAll((els) => els.map((e) => (e as HTMLElement).dataset.name))).toEqual(['Maths', 'Physics']);
  await page.evaluate(() => {
    const el = document.querySelector('.s-aim-subj[data-name="Physics"]') as HTMLInputElement;
    el.value = '90';
    (window as any).saveSettings({ quiet: true });
  });
  expect((await stored(page, 'cos_aims')).subjects).toEqual({ Physics: 90 });
});

test('Tasks: each subject has its own chip and shows only its own tasks', async ({ page }) => {
  await open(page, { cos_custom_tasks: [task('t1', 'Integration sheet', 'Maths'), task('t2', 'Lens file', 'Physics')] });
  await go(page, 'assignments');
  await expect(page.locator('.tk-subj-pick')).toHaveCount(3);   // All, Maths, Physics
  await page.locator('.tk-subj-pick[title="Physics"]').click();
  const list = page.locator('#page-assignments');
  await expect(list.locator('.tk-page')).toContainText('Lens file');
  await expect(list.getByText('Integration sheet')).toHaveCount(0);
});

for (const [subject, title] of [['Maths', 'Integration sheet'], ['Physics', 'Lens file']]) {
  test(`editing a ${subject} task keeps it in ${subject}`, async ({ page }) => {
    await open(page, { cos_custom_tasks: [task('t1', title, subject)] });
    await page.evaluate(() => (window as any).showAddTaskModal('t1'));
    await expect(page.locator('#task-subject option:checked')).toHaveText(subject);
    await page.getByTestId('task-title').fill(`${title} v2`);
    await page.getByTestId('task-save').click();
    await expect.poll(async () => (await stored(page, 'cos_custom_tasks')).map((t: any) => `${t.title}: ${t.subject}`)).toEqual([`${title} v2: ${subject}`]);
  });
}

test('typing a task finds the subject by its name, never by "sub" inside a word', async ({ page }) => {
  await open(page);
  const add = async (text: string) => {
    await page.evaluate(async (t) => {
      const w = window as any;
      w.navigate('dashboard');
      const input = ([...document.querySelectorAll('#quick-add-input')].find((e: any) => e.offsetParent !== null) || document.getElementById('quick-add-input')) as HTMLInputElement;
      input.value = t;
      await w.handleQuickAdd();
      if (w._qaFinalize) w._qaFinalize();
    }, text);
    return (await stored(page, 'cos_custom_tasks')).find((t: any) => t.title.startsWith(text.slice(0, 12))).subject;
  };
  expect(await add('Submit Physics file')).toBe('Physics');
  expect(await add('Subscribe to the newsletter')).toBe('General');
});

test('adding material from Physics goes into Physics, not the first subject with that code', async ({ page }) => {
  await open(page, { cos_custom_links: SECTIONS });
  await subjectPage(page, 'Physics');
  await page.getByRole('button', { name: '+ Link or file' }).click();
  await page.locator('#lrm-label').fill('Lens notes');
  await page.locator('#lrm-url').fill('https://example.com/lens');
  await page.getByRole('button', { name: 'Save Material' }).click();
  await expect.poll(async () => (await stored(page, 'cos_custom_links')).map((l: any) => [l.subject, ...l.resources.map((x: any) => x.label)])).toEqual([['Maths', 'Maths notes'], ['Physics', 'Lens notes']]);
});

test('with no Physics section yet, it offers a new one for Physics', async ({ page }) => {
  await open(page, { cos_custom_links: SECTIONS.slice(0, 1) });
  await subjectPage(page, 'Physics');
  await page.getByRole('button', { name: '+ Link or file' }).click();
  await expect(page.locator('#lsm-name')).toHaveValue('Physics');
});
