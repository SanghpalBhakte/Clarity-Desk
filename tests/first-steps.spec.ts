import { test, expect } from '@playwright/test';
import { oldWelcomeFirst } from './helpers/old-welcome';

test.beforeEach(oldWelcomeFirst);

// A new student's first days, tapped through in a real browser on the live address with every
// outside service blocked: the page comes from the test server and the counts are caught here,
// so nothing reaches the real GoatCounter. Fixed clock: Tuesday 27 October 2026, 10:20.
const LIVE = 'https://claritydesk.web.app';
test.use({ serviceWorkers: 'block' });

for (const counting of [true, false]) {
  test(`first steps are ${counting ? 'each counted once' : 'not counted when switched off'}`, async ({ page, baseURL }) => {
    const counts: string[] = [], at: number[] = [];
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((optOut) => {
      Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
      if (optOut && !localStorage.getItem('cos_usage')) localStorage.setItem('cos_usage', JSON.stringify({ optOut: true }));
    }, !counting);
    await page.context().route('**/*', async (r) => {
      const url = new URL(r.request().url());
      if (url.hostname.endsWith('goatcounter.com')) { counts.push(url.searchParams.get('p')!); at.push(performance.now()); return r.fulfill({ status: 200, body: '' }); }
      if (url.origin !== LIVE) return r.abort();
      return r.fulfill({ response: await r.fetch({ url: baseURL + url.pathname + url.search }) });
    });
    const NEW = /^(first_open|setup_started|first_class_saved|first_mark_saved|first_task_saved|day2_return|day7_return)\//;
    const steps = () => counts.filter((c) => NEW.test(c)).map((c) => c.replace(/\/[a-z0-9]{4}$/, ''));
    const now = async (want: string[]) => counting ? expect.poll(steps).toEqual(want) : expect(steps()).toEqual([]);
    const open = async (day: string, search = '') => {
      await page.clock.setFixedTime(new Date(`${day}T10:20:00`));
      await page.goto(`${LIVE}/${search}`, { waitUntil: 'load' });
      await expect(page.locator('#page-dashboard > *').first()).toBeAttached();   // the fixed clock hides the cd-app-ready mark
    };

    await open('2026-10-27', '?ref=shorts');
    await now(['first_open/new/shorts']);

    // First deadline, typed on the welcome.
    await page.locator('#ob-due').fill('Lab report due Friday');
    await page.locator('#onboarding-backdrop').getByRole('button', { name: 'Review deadline' }).click();
    await now(['first_open/new/shorts', 'setup_started/shorts']);
    await page.getByTestId('add-task-modal').getByRole('button', { name: 'Add to Today' }).click();
    await now(['first_open/new/shorts', 'setup_started/shorts', 'first_task_saved/shorts']);
    await page.locator('#reminder-sheet-backdrop').getByRole('button', { name: 'OK' }).click();   // offered once, after the first deadline

    // First class, typed in, then marked.
    await page.evaluate(() => (window as any).setupAddClasses());
    const sheet = page.locator('#tt-entry-modal-backdrop');
    await sheet.locator('#tte-subject').fill('Maths');
    await sheet.getByRole('button', { name: 'Save Class' }).click();
    await expect(sheet).toHaveCount(0);
    await page.evaluate(() => (window as any).navigate('dashboard'));
    await now(['first_open/new/shorts', 'setup_started/shorts', 'first_task_saved/shorts', 'first_class_saved/shorts']);
    await page.locator('#page-dashboard').getByRole('button', { name: /Present/ }).first().click();
    await expect(page.getByText(/^Maths · Present/).first()).toBeVisible();   // typed without a code: the name, not "SUB"
    const four = ['first_open/new/shorts', 'setup_started/shorts', 'first_task_saved/shorts', 'first_class_saved/shorts', 'first_mark_saved/shorts'];
    await now(four);
    const desk = () => page.evaluate(() => ['cos_attendance', 'cos_custom_tasks', 'cos_custom_timetable'].map((k) => localStorage.getItem(k)).join('|'));
    expect(await desk()).toContain('attended');

    // Later days: each return once, nothing repeated.
    await open('2026-10-28');
    await now([...four, 'day2_return/shorts']);
    await open('2026-11-03');
    await now([...four, 'day2_return/shorts', 'day7_return/shorts']);
    await open('2026-11-04');
    await page.waitForTimeout(500);
    await now([...four, 'day2_return/shorts', 'day7_return/shorts']);
    if (!counting) expect(counts).toEqual([]);
    // GoatCounter refuses the fifth in a second, so one phone never comes near it.
    expect(Math.max(0, ...at.map((t) => at.filter((x) => x >= t && x < t + 1000).length))).toBeLessThan(4);
    expect(errors).toEqual([]);
  });
}
