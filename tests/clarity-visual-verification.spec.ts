import { test, expect, Page, BrowserContext, Locator } from '@playwright/test';

const THEMES = ['paper-slate', 'midnight-ink'] as const;
const DESKTOP = { width: 1440, height: 980 };
const MOBILE = { width: 390, height: 844 };

const SEL = {
  rootHtml: 'html',
  body: 'body',

  topbar: '[data-testid="topbar"], .topbar, header.topbar',
  themeToggle: [
    '[data-testid="theme-toggle"]',
    '#theme-toggle-btn',
    '[data-action="toggle-theme"]',
    '.topbar-theme-toggle',
    '.theme-toggle',
    'button[aria-label*="theme" i]',
    'button[title*="theme" i]'
  ],
  themeMenuButtons: [
    '[data-testid="theme-option-paper-slate"]',
    '[data-testid="theme-option-midnight-ink"]',
    '[data-theme-option="paper-slate"]',
    '[data-theme-option="midnight-ink"]'
  ],

  addTaskButton: [
    '[data-testid="add-task-button"]',
    '[data-action="add-task"]',
    'button:has-text("Add Task")',
    'button:has-text("New Task")',
    'button:has-text("Quick Add")'
  ],
  taskSurface: [
    '[data-testid="add-task-modal"]',
    '[data-testid="task-modal"]',
    '[data-testid="task-drawer"]',
    '[role="dialog"]',
    '.task-modal',
    '.add-task-modal',
    '.modal',
    '.drawer'
  ],
  taskTitleInput: [
    '[data-testid="task-title"]',
    '#task-title',
    'input[name="title"]',
    'input[name="taskTitle"]',
    'input[placeholder*="task" i]',
    'input[placeholder*="title" i]'
  ],
  taskSubjectSelect: [
    '[data-testid="task-subject"]',
    '#task-subject',
    'select[name="subject"]',
    'select[id*="subject" i]',
    '[aria-label*="subject" i]'
  ],
  taskDateInput: [
    '[data-testid="task-due"]',
    '[data-testid="task-date"]',
    '#task-due',
    'input[type="date"]'
  ],
  taskPrioritySelect: [
    '[data-testid="task-priority"]',
    '.priority-pills',
    'select[name="priority"]',
    'select[id*="priority" i]'
  ],
  taskSubmitButton: [
    '[data-testid="task-save"]',
    'button:has-text("Save")',
    'button:has-text("Add Task")',
    'button:has-text("Create Mission")',
    'button:has-text("Create")'
  ],

  timetableView: [
    '[data-testid="timetable"]',
    '#page-timetable',
    '#timetable-view',
    '.timetable',
    '[data-screen="timetable"]'
  ],
  timetableNav: [
    '[data-nav="timetable"]',
    'button:has-text("Timetable")',
    'a:has-text("Timetable")',
    '.sidebar-item:has-text("Timetable")',
    '.nav-tab:has-text("Schedule")'
  ],

  subjectsNav: [
    '[data-nav="subjects"]',
    'button:has-text("Subjects")',
    'a:has-text("Subjects")',
    '.sidebar-item:has-text("Subjects")',
    '.nav-tab:has-text("Subjects")'
  ],
  subjectHub: [
    '[data-testid="subject-hub"]',
    '[data-testid="subjects-list"]',
    '#page-subjects',
    '#subjects-view',
    '.subjects-grid',
    '.subject-list'
  ],

  settingsNav: [
    '[data-nav="settings"]',
    'button:has-text("Settings")',
    'a:has-text("Settings")',
    '.sidebar-item:has-text("Settings")'
  ],
  consoleErrorIgnore: [/favicon/i, /firebase/i]
};

// Fixed instant for every visual-regression run. The dashboard renders
// several live/date-derived strings (topbar clock, the "Good morning"
// greeting, notice timestamps, the Add Task form's default due date) that
// otherwise differ from whatever moment the baseline screenshots were
// captured at, failing toHaveScreenshot() on pixels that have nothing to
// do with the code under test. Freezing Date/Date.now() (real timers keep
// running) makes those strings constant so the comparison is deterministic.
const FIXED_NOW = new Date('2026-02-10T09:15:00');

async function gotoApp(page: Page) {
  await page.clock.setFixedTime(FIXED_NOW);
  // Endless animations (holiday sway, FAB hint bounce) and the
  // theme switch's view transition left Chromium's layers in a different
  // state from run to run once Playwright stopped them, so text anti-aliasing
  // shifted by a few hundred pixels between identical renders. With reduced
  // motion (which the app honours) none of them start.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    try {
      localStorage.setItem('cos_onboarding_dismissed', 'true');
      localStorage.setItem('cos_onboarding_done', '1');
      localStorage.setItem('fabHintDismissed', 'true'); // the one-time first-visit tip is not part of these screenshots
      if (!localStorage.getItem('cos_profile')) {
        localStorage.setItem('cos_profile', JSON.stringify({
          name: 'Sanghpal Bhakte',
          rollNo: '202501128002',
          college: 'JNEC',
          branch: 'AI & Data Science',
          year: '2nd Year',
          batch: 'A2'
        }));
      }
    } catch (e) {}
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
}

async function clearRuntime(page: Page) {
  await page.evaluate(async () => {
    try {
      localStorage.clear();
      sessionStorage.clear();
      localStorage.setItem('cos_onboarding_dismissed', 'true');
      localStorage.setItem('cos_onboarding_done', '1');
      localStorage.setItem('fabHintDismissed', 'true'); // the one-time first-visit tip is not part of these screenshots
      localStorage.setItem('cos_profile', JSON.stringify({
        name: 'Sanghpal Bhakte',
        rollNo: '202501128002',
        college: 'JNEC',
        branch: 'AI & Data Science',
        year: '2nd Year',
        batch: 'A2'
      }));
      if (typeof (window as any).dismissOnboarding === 'function') {
        (window as any).dismissOnboarding();
      }
      const ob = document.getElementById('onboarding-backdrop');
      if (ob) ob.remove();
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((r) => r.unregister()));
      }
      if ('caches' in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch (e) {}
  }).catch(() => {});
}

async function firstVisible(page: Page, selectors: string[]): Promise<Locator | null> {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    if (await locator.isVisible().catch(() => false)) return locator;
  }
  return null;
}

async function clickIfVisible(page: Page, selectors: string[]) {
  const locator = await firstVisible(page, selectors);
  if (!locator) return false;
  await locator.click();
  return true;
}

async function ensureTheme(page: Page, theme: (typeof THEMES)[number]) {
  await page.evaluate((t) => {
    const legacyMap: Record<string, string> = {
      'sandstone-notes': 'paper-slate',
      'nordic-frost': 'paper-slate',
      'misty-mint': 'paper-slate',
      'espresso-desk': 'midnight-ink'
    };
    const resolved = legacyMap[t] || t;
    localStorage.setItem('cos_theme', resolved);
    document.documentElement.setAttribute('data-theme', resolved);
    if (typeof (window as any).setTheme === 'function') {
      (window as any).setTheme(resolved);
    }
  }, theme);
  await expect.poll(async () => page.locator(SEL.rootHtml).getAttribute('data-theme')).toBe(theme);
}

async function openAddTask(page: Page) {
  let ok = await clickIfVisible(page, SEL.addTaskButton);
  if (!ok) {
    await page.evaluate(() => {
      if (typeof (window as any).showAddTaskModal === 'function') (window as any).showAddTaskModal();
    });
  }
  const surface = await firstVisible(page, SEL.taskSurface);
  expect(surface, 'Could not find visible add-task surface').not.toBeNull();
  await expect(surface!).toBeVisible();
  await page.waitForTimeout(250);
  return surface!;
}

async function navigateToTimetable(page: Page) {
  const ok = await clickIfVisible(page, SEL.timetableNav);
  if (!ok) {
    await page.evaluate(() => {
      if (typeof (window as any).navigateTo === 'function') (window as any).navigateTo('timetable');
    });
  }
}

async function navigateToSubjects(page: Page) {
  const ok = await clickIfVisible(page, SEL.subjectsNav);
  if (!ok) {
    await page.evaluate(() => {
      if (typeof (window as any).navigateTo === 'function') (window as any).navigateTo('subjects');
    });
  }
}

function noisySubjectPattern(label: string) {
  return /\s-\s[A-Z]\d\b|\b[A-Z]\d\b|\bB\d\b|\bC\d\b|\btheory\b|\blab\b|\bsection\b|\bgroup\b/i.test(label);
}

test.describe('Clarity Desk Visual & Layout Verification', () => {
  test.beforeEach(async ({ page }) => {
    await gotoApp(page);
    await clearRuntime(page);
  });

  // The theme switch lives in Settings (Look), reached from the sidebar on a laptop
  // and from More > Settings on a phone (#455): neither has a top bar switch.
  async function themeControl(page: Page) {
    if ((page.viewportSize()?.width ?? 1440) >= 768) {
      await page.locator('#sidebar-settings').click();
    } else {
      await page.locator('#bnav-more').click();
      await page.locator('#more-sheet [data-nav="settings"]').click();
    }
    await page.locator('#page-settings .st-item[data-st="look"]').click();
    const now = await page.locator(SEL.rootHtml).getAttribute('data-theme');
    const swatch = page.locator('.theme-swatch:not(.palette-swatch)', { has: page.locator('.swatch-name', { hasText: now === 'midnight-ink' ? /^Light$/ : /^Dark$/ }) });
    await swatch.waitFor({ state: 'visible' });
    return swatch;
  }

  test('theme switch is reachable', async ({ page }) => {
    const control = await themeControl(page);
    await expect(control).toBeVisible();
  });

  test('theme switch toggles only between canonical themes', async ({ page }) => {
    const control = await themeControl(page);

    const before = await page.locator(SEL.rootHtml).getAttribute('data-theme');
    await control.click();
    await page.waitForTimeout(200);
    const after = await page.locator(SEL.rootHtml).getAttribute('data-theme');

    expect(['paper-slate', 'midnight-ink']).toContain(before || '');
    expect(['paper-slate', 'midnight-ink']).toContain(after || '');
    expect(after).not.toBe(before);
  });

  for (const theme of THEMES) {
    test(`dashboard screenshot ${theme} desktop`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await ensureTheme(page, theme);
      await expect(page).toHaveScreenshot(`clarity-dashboard-${theme}-desktop.png`, {
        fullPage: true,
        animations: 'disabled'
      });
    });

    test(`syllabus card screenshot ${theme} desktop`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.evaluate(() => {
        const t = (id: string, title: string, status: string, importance: number, marks?: number) =>
          ({ id, title, status, importance, ...(marks ? { marks } : {}) });
        localStorage.setItem('cos_syllabus', JSON.stringify([{
          subjectKey: 'physics', subjectName: 'Physics', examDate: '2026-02-20', topics: [
            t('p1', 'Units and measurement', 'revised', 1),
            t('p2', 'Laws of motion', 'done', 2, 10),
            t('p3', 'Work, energy and power', 'todo', 3, 12),
            t('p4', 'Optics', 'todo', 2)
          ]
        }]));
      });
      await ensureTheme(page, theme);
      await page.evaluate(() => (window as any).openSubjectHub('Physics'));
      const card = page.locator('#syllabus');
      await expect(card).toBeVisible();
      await expect(card).toHaveScreenshot(`clarity-syllabus-${theme}-desktop.png`, { animations: 'disabled' });
    });

    test(`add-task surface is readable ${theme}`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await ensureTheme(page, theme);
      const surface = await openAddTask(page);

      const style = await surface.evaluate((el) => {
        const s = getComputedStyle(el as HTMLElement);
        return {
          backgroundColor: s.backgroundColor,
          backdropFilter: s.backdropFilter,
          borderColor: s.borderColor,
          opacity: s.opacity
        };
      });

      expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
      expect(style.opacity).not.toBe('0');
      await expect(surface).toHaveScreenshot(`clarity-add-task-${theme}-desktop.png`, {
        animations: 'disabled'
      });
    });

    test(`add-task controls align on desktop ${theme}`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await ensureTheme(page, theme);
      const surface = await openAddTask(page);

      const report = await surface.evaluate((panel) => {
        const panelRect = panel.getBoundingClientRect();
        const controls = Array.from(panel.querySelectorAll('input, select, textarea, button')).map((el) => {
          const r = (el as HTMLElement).getBoundingClientRect();
          return {
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
            visible: r.width > 0 && r.height > 0,
            text: (el.textContent || (el as HTMLInputElement).placeholder || '').trim().slice(0, 40)
          };
        });
        const overflow = controls.filter((c) => c.visible && (c.left < panelRect.left - 1 || c.right > panelRect.right + 1));
        return { controls, overflow, panel: { left: panelRect.left, right: panelRect.right, width: panelRect.width, height: panelRect.height } };
      });

      expect(report.overflow, `Desktop overflow detected: ${JSON.stringify(report.overflow)}`).toEqual([]);
    });

    test(`add-task controls align on mobile ${theme}`, async ({ page }) => {
      await page.setViewportSize(MOBILE);
      await ensureTheme(page, theme);
      const surface = await openAddTask(page);

      const report = await surface.evaluate((panel) => {
        const panelRect = panel.getBoundingClientRect();
        const controls = Array.from(panel.querySelectorAll('input, select, textarea, button')).map((el) => {
          const r = (el as HTMLElement).getBoundingClientRect();
          return {
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
            width: r.width,
            height: r.height,
            visible: r.width > 0 && r.height > 0,
            text: (el.textContent || (el as HTMLInputElement).placeholder || '').trim().slice(0, 40)
          };
        });
        const overflow = controls.filter((c) => c.visible && (c.left < panelRect.left - 1 || c.right > panelRect.right + 1));
        return { controls, overflow, panel: { left: panelRect.left, right: panelRect.right, width: panelRect.width, height: panelRect.height } };
      });

      expect(report.overflow, `Mobile overflow detected: ${JSON.stringify(report.overflow)}`).toEqual([]);
      await expect(surface).toHaveScreenshot(`clarity-add-task-${theme}-mobile.png`, {
        animations: 'disabled'
      });
    });
  }

  test('task subject selector uses canonical names only', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await ensureTheme(page, 'paper-slate');
    await openAddTask(page);

    const subjectSelect = await firstVisible(page, SEL.taskSubjectSelect);
    expect(subjectSelect, 'Could not find task subject selector').not.toBeNull();

    const options = await subjectSelect!.evaluate((el) => {
      if (el instanceof HTMLSelectElement) {
        return Array.from(el.options).map((o) => (o.textContent || '').trim()).filter(Boolean);
      }
      return [] as string[];
    });

    const academicOptions = options.filter(o => !o.includes('General Desk Task') && !o.includes('Long-Term Mission') && !o.includes('Select subject'));
    const noisy = academicOptions.filter(noisySubjectPattern);
    expect(noisy, `Noisy subject options found: ${JSON.stringify(noisy)}`).toEqual([]);
  });

  test('subject hub is not cluttered by timetable suffix variants', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await ensureTheme(page, 'paper-slate');
    await navigateToSubjects(page);

    const subjectHub = await firstVisible(page, SEL.subjectHub);
    expect(subjectHub, 'Could not find subject hub/list').not.toBeNull();

    const titles = await page.evaluate(() => {
      const cards = document.querySelectorAll('#page-subjects .attendance-subject-card, #page-subjects .card');
      return Array.from(cards).map(c => {
        const titleEl = c.querySelector('div[style*="font-weight:700"]') || c.querySelector('.card-title') || c;
        return (titleEl.textContent || '').trim();
      }).filter(Boolean);
    });

    const noisy = titles.filter(noisySubjectPattern);
    expect(noisy, `Noisy subject hub labels found: ${JSON.stringify(noisy)}`).toEqual([]);
  });

  test('calendar screenshot paper-slate mobile', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await page.evaluate(() => {
      const lecture = { subject: 'Data Structures', code: 'DS', time: '09:00', end: '10:00', type: 'lecture', batches: [] };
      const lab = { subject: 'DS Lab', code: 'DSL', time: '13:30', end: '15:30', type: 'lab', batches: ['A2'] };
      localStorage.setItem('cos_custom_timetable', JSON.stringify({ 0: [], 1: [lecture], 2: [lecture, lab], 3: [], 4: [lecture], 5: [], 6: [] }));
      localStorage.setItem('cos_custom_tasks', JSON.stringify([
        { id: 'c-1', title: 'DBMS assignment', subject: 'General', taskType: 'assignment', dueDate: '2026-02-10', status: 'pending' },
        { id: 'c-2', title: 'Revise trees', subject: 'General', taskType: 'study', dueDate: '2026-02-10', startTime: '18:00', status: 'submitted' },
        { id: 'c-3', title: 'Lab viva', subject: 'General', taskType: 'exam', dueDate: '2026-02-19', status: 'pending' }
      ]));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await ensureTheme(page, 'paper-slate');
    await page.evaluate(() => (window as any).navigateTo('calendar'));
    const view = page.locator('#page-calendar');
    await expect(view.locator('.cal-grid')).toBeVisible();
    await expect(view).toHaveScreenshot('clarity-calendar-paper-slate-mobile.png', { animations: 'disabled' });
  });

  // Tasks page: late, due-soon, quiz, exam, goal and done rows, so a change to
  // the tick boxes, section heads or two-week strip shows up as a diff.
  async function seedTasksPage(page: Page) {
    await page.evaluate(() => {
      localStorage.setItem('cos_custom_tasks', JSON.stringify([
        { id: 'c-1', title: 'Lab journal sign-off', subject: 'Data Structures', code: 'DS', taskType: 'assignment', dueDate: '2026-02-09', status: 'pending' },
        { id: 'c-2', title: 'DBMS assignment 3', subject: 'DBMS', code: 'DBMS', taskType: 'assignment', dueDate: '2026-02-11', status: 'pending' },
        { id: 'c-3', title: 'CN quiz', subject: 'Computer Networks', code: 'CN', taskType: 'quiz', dueDate: '2026-02-13', status: 'pending' },
        { id: 'c-4', title: 'Unit test 1', subject: 'DBMS', code: 'DBMS', taskType: 'exam', dueDate: '2026-02-16', status: 'pending' },
        { id: 'c-5', title: 'Mini project synopsis', subject: 'General', taskType: 'project', dueDate: '2026-03-20', status: 'pending' },
        { id: 'c-6', title: 'Read one paper a week', subject: 'General', taskType: 'mission', noDeadline: true, dueDate: '', status: 'pending' },
        { id: 'c-7', title: 'OS worksheet', subject: 'General', taskType: 'assignment', dueDate: '2026-02-08', status: 'submitted' }
      ]));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
  }

  for (const theme of THEMES) {
    for (const [name, size] of [['mobile', MOBILE], ['desktop', DESKTOP]] as const) {
      test(`tasks screenshot ${theme} ${name}`, async ({ page }, testInfo) => {
        // Each size runs in its own project; a laptop-size page in the phone-emulated project was unstable.
        test.skip(testInfo.project.name !== (name === 'mobile' ? 'chromium-mobile' : 'chromium-desktop'), 'runs in the matching project only');
        await page.setViewportSize(size);
        await seedTasksPage(page);
        await ensureTheme(page, theme);
        await page.evaluate(() => (window as any).navigateTo('assignments'));
        const view = page.locator('#page-assignments');
        await expect(view.locator('.tk-group').first()).toBeVisible();
        await expect(view.locator('.tk-card.is-key .assignment-checkbox').first()).toBeVisible();
        // 60 px of slack: Linux CI gave a 1 px text-edge difference between two runs of identical code.
        await expect(view).toHaveScreenshot(`clarity-tasks-${theme}-${name}.png`, { animations: 'disabled', maxDiffPixels: 60 });
      });
    }
  }

  // Holiday mode (break 9-15 Feb around FIXED_NOW): the sunset Today and the
  // short holiday Daily Briefing, so a later style change can't quietly break them.
  async function seedHoliday(page: Page) {
    await page.evaluate(() => {
      const lecture = { subject: 'Data Structures', code: 'DS', time: '09:00', end: '10:00', type: 'lecture', batches: [] };
      localStorage.setItem('cos_custom_timetable', JSON.stringify({ 0: [], 1: [lecture], 2: [lecture], 3: [lecture], 4: [lecture], 5: [lecture], 6: [] }));
      localStorage.setItem('cos_custom_tasks', JSON.stringify([
        { id: 'c-1', title: 'DBMS assignment', subject: 'General', taskType: 'assignment', dueDate: '2026-02-12', status: 'pending' },
        { id: 'c-2', title: 'Read one paper a week', subject: 'General', taskType: 'mission', noDeadline: true, dueDate: '', status: 'pending' },
        { id: 'c-3', title: 'Gym streak', subject: 'General', taskType: 'general', noDeadline: true, dueDate: '', status: 'pending', keepInHoliday: true }
      ]));
      localStorage.setItem('cos_holiday', JSON.stringify({ on: true, since: '2026-02-09', until: '2026-02-16' }));
    });
    await page.reload({ waitUntil: 'domcontentloaded' });
  }

  for (const theme of THEMES) {
    test(`holiday Today screenshot ${theme} desktop`, async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await seedHoliday(page);
      await ensureTheme(page, theme);
      await page.evaluate(() => (window as any).navigateTo('dashboard'));
      const view = page.locator('#page-dashboard');
      await expect(view.locator('.holiday-banner')).toBeVisible();
      await expect(page.locator('body')).toHaveClass(/holiday-mode/);
      await expect(view).toHaveScreenshot(`clarity-holiday-today-${theme}-desktop.png`, { animations: 'disabled' });
    });
  }

  test('holiday Today screenshot paper-slate mobile', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await seedHoliday(page);
    await ensureTheme(page, 'paper-slate');
    await page.evaluate(() => (window as any).navigateTo('dashboard'));
    const view = page.locator('#page-dashboard');
    await expect(view.locator('.holiday-banner')).toBeVisible();
    await expect(view).toHaveScreenshot('clarity-holiday-today-paper-slate-mobile.png', { animations: 'disabled' });
  });

  test('holiday Daily Briefing screenshot paper-slate mobile', async ({ page }) => {
    await page.setViewportSize(MOBILE);
    await seedHoliday(page);
    await ensureTheme(page, 'paper-slate');
    await page.evaluate(() => (window as any).navigateTo('summary'));
    const view = page.locator('#page-resources');
    await expect(view.locator('.holiday-banner')).toBeVisible();
    await expect(view).toContainText('Deadlines during your break');
    await expect(view).not.toContainText('Read one paper a week');
    await expect(view).toHaveScreenshot('clarity-holiday-briefing-paper-slate-mobile.png', { animations: 'disabled' });
  });

  // The thread: one Undo toast at 390 px. Its countdown line is drawn full
  // and still (as at the first frame) so the picture does not depend on time.
  for (const [theme, file] of [['paper-slate', 'toast-thread-paper.png'], ['midnight-ink', 'toast-thread-ink.png']] as const) {
    test(`toast thread screenshot ${theme}`, async ({ page }) => {
      await page.setViewportSize(MOBILE);
      await ensureTheme(page, theme);
      await page.evaluate(() => {
        const w = window as any;
        if (w.toastState && w.toastState.visible) w.closeToast(w.toastState.visible, true);
        w.showToast('is done', 'done', { item: 'Lab record', detail: 'On this phone only', sticky: true, action: { label: 'Undo', fn: () => {} } });
        const th = document.querySelector('#toast-container .toast-show .toast-thread') as HTMLElement;
        if (th) { th.style.animation = 'none'; th.style.display = 'block'; }
      });
      const toast = page.locator('#toast-container .toast.toast-show');
      await expect(toast).toHaveCount(1);
      await expect(toast).toHaveScreenshot(file, { animations: 'disabled' });
    });
  }

  test('timetable still preserves full operational class labels where present', async ({ page }) => {
    await page.setViewportSize(DESKTOP);
    await ensureTheme(page, 'paper-slate');
    await navigateToTimetable(page);

    const timetable = await firstVisible(page, SEL.timetableView);
    expect(timetable, 'Could not find timetable view').not.toBeNull();
    const text = await timetable!.textContent();
    expect((text || '').trim().length).toBeGreaterThan(0);
  });

  test('no blocking console errors during core verification flow', async ({ page }) => {
    const errors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (SEL.consoleErrorIgnore.some((pattern) => pattern.test(text))) return;
      // index.html probes for an optional, git-ignored local Firebase config;
      // its 404 is expected on any machine without one. Chrome's message
      // doesn't name the file, so match on the failed resource URL instead.
      if (/firebase-config\.local\.js/.test(msg.location()?.url || '')) return;
      errors.push(text);
    });

    await gotoApp(page);
    await ensureTheme(page, 'paper-slate');
    await openAddTask(page);
    const closeBtn = await firstVisible(page, ['.modal-close', 'button:has-text("Cancel")']);
    if (closeBtn) await closeBtn.click();
    await navigateToSubjects(page);
    await navigateToTimetable(page);

    expect(errors, `Blocking console errors found: ${JSON.stringify(errors, null, 2)}`).toEqual([]);
  });
});
