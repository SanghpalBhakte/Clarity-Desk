import { test, expect, Page } from '@playwright/test';
import { MESSY_DESK, MESSY_FLAGS, MESSY_AT } from './messy-desk.mjs';

// Settings: one short list, each row opens its own section, and no save can clear a setting it did not show.

const PROFILE = { name: 'Asha', college: 'Sample College', branch: 'CSE', year: 'SE', rollNo: '42', batch: 'A1', examDate: '2027-01-02', examLabel: 'End-Sem', studyMode: '' };
const PREFS = { taskUpcoming: 'same_day', taskOverdue: 'off', classReminders: '1_hour', attendanceAlerts: 'weekly', newNotices: 'instant', dailySummaryTime: '07:15', ongoingNudges: 'daily', ongoingNudgeTime: '17:30', markReminder: 'evening' };

async function openSettings(page: Page, seed: Record<string, unknown> = {}) {
  await page.addInitScript((d) => {
    if (sessionStorage.getItem('__seeded')) return;
    sessionStorage.setItem('__seeded', '1');
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    for (const [k, v] of Object.entries(d)) localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  }, seed);
  await page.goto('/');
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => (window as any).navigate('settings'));
  await expect(page.locator('#page-settings')).toBeVisible();
}
const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), key);

test.describe('Saving', () => {
  test('a field that is not on the page keeps its saved value', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE, cos_att_target: 80, cos_notif_prefs: PREFS });
    await page.evaluate(() => {
      document.querySelectorAll('#page-settings input[id], #page-settings select[id]').forEach((e) => e.remove());
      (window as any).saveSettings({ quiet: true });
    });
    expect(await stored(page, 'cos_profile')).toMatchObject(PROFILE);
    expect(await stored(page, 'cos_att_target')).toBe(80);
    expect(await stored(page, 'cos_notif_prefs')).toMatchObject(PREFS);
  });

  test('a field the student empties is saved empty', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.evaluate(() => {
      const el = document.getElementById('s-college') as HTMLInputElement;
      el.value = '';
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(await stored(page, 'cos_profile')).toMatchObject({ ...PROFILE, college: '' });
  });
});

// ── The home and its sections (phone) ─────────────────────────────────
const row = (page: Page, key: string) => page.locator(`.st-item[data-st="${key}"]`);
const openRow = async (page: Page, key: string) => {
  await row(page, key).click();
  await expect(page.locator(`#st-${key}`)).toBeVisible();
  await page.waitForTimeout(450); // the sheet has slid in
};
const PHONE = { width: 393, height: 852 };

test.describe('Home', () => {
  test.use({ viewport: PHONE });

  test('seven rows, no open section, and it fits one screen', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await expect(page.locator('.st-item')).toHaveCount(7);
    await expect(page.locator('.st-sec:visible')).toHaveCount(0);
    await expect(page.locator('.st-item b')).toHaveText(['Reminders', 'Attendance', 'Exams and holidays', 'Look', 'Subjects', 'Data and privacy', 'Help and what’s new']);
    // The last row ends above the tab bar without scrolling.
    const last = (await row(page, 'help').boundingBox())!;
    expect(last.y + last.height).toBeLessThanOrEqual((await page.locator('.bottom-nav').boundingBox())!.y);
    for (const b of await page.locator('.st-home button:visible').all()) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    for (const r of await page.locator('.st-item').all()) expect((await r.boundingBox())!.height).toBeGreaterThanOrEqual(58);
  });

  test('a new student sees plain words, never undefined or 0 of 0', async ({ page }) => {
    await openSettings(page);
    await expect(page.locator('.st-me-name')).toHaveText('Add your name');
    await expect(page.locator('.st-me-where')).toHaveText(/^Only on this (phone|computer)$/);
    await expect(row(page, 'exams').locator('.st-val')).toHaveText('');
    await expect(row(page, 'subjects').locator('.st-val')).toHaveText('');
    await expect(row(page, 'data').locator('.st-val')).toHaveText('No backup');
    expect(await page.locator('#page-settings').innerText()).not.toMatch(/undefined|NaN|null|0 of 0|\[object/);
  });

  test('the card and the rows show what is saved', async ({ page }) => {
    await page.clock.install({ time: new Date('2026-12-26T10:00:00+05:30') });
    await openSettings(page, { cos_profile: PROFILE, cos_att_target: 80, cos_last_backup: '2026-12-20', cos_accent: 'lavender' });
    await expect(page.locator('.st-me-name')).toHaveText('Asha');
    await expect(page.locator('.st-me-sub')).toHaveText('CSE, SE · Roll no. 42');
    await expect(page.locator('.st-me-where')).toHaveText('Backed up 20 Dec 2026');
    await expect(row(page, 'attendance').locator('.st-val')).toHaveText('Above 80%');
    await expect(row(page, 'exams').locator('.st-val')).toHaveText('End-Sem, 7 days');
    await expect(row(page, 'look').locator('.st-val')).toHaveText('Campus Sunset');
    await expect(row(page, 'data').locator('.st-val')).toHaveText('Backed up');
  });

  for (const [date, words] of [['2026-12-26', 'End-Sem, today'], ['2026-12-27', 'End-Sem, 1 day'], ['2026-12-20', '']]) {
    test(`an exam on ${date} reads "${words}"`, async ({ page }) => {
      await page.clock.install({ time: new Date('2026-12-26T10:00:00+05:30') });
      await openSettings(page, { cos_profile: { ...PROFILE, examDate: date } });
      await expect(row(page, 'exams').locator('.st-val')).toHaveText(words);
    });
  }

  test('a long name and college stay inside a 320 px phone', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openSettings(page, { cos_profile: { ...PROFILE, name: 'Venkatanarasimharajuvaripeta Subramaniam', branch: 'Artificial Intelligence and Data Science', year: 'Third year', rollNo: '2026/AI/DS/00042', examLabel: 'Semester practical examination', examDate: '2030-01-01' } });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
    for (const r of await page.locator('.st-item').all()) expect((await r.boundingBox())!.height).toBeLessThanOrEqual(76);
    await expect(row(page, 'exams').locator('.st-val')).toHaveText(/^\d+ days$/);
  });

  test('Back up on the card makes a file and the card says so', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    const file = page.waitForEvent('download');
    await page.locator('.st-me-backup').click();
    expect((await file).suggestedFilename()).toContain('clarity-desk-backup');
    await expect(page.locator('.st-me-where')).toHaveText(/^Backed up \d/);
    await expect(row(page, 'data').locator('.st-val')).toHaveText('Backed up');
  });
});

test.describe('Sections on a phone', () => {
  test.use({ viewport: PHONE });

  test('every setting is on the page once, in its section', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    const where: Record<string, string[]> = {
      profile: ['s-name', 's-roll', 's-batch', 's-branch', 's-year', 's-college', 'nc-wa-url', 'nc-wa-title', 's-self-study'],
      reminders: ['np-class-reminders', 'np-task-upcoming', 'np-task-overdue', 'np-attendance-alerts', 'np-ongoing-nudges', 'np-nudge-time', 'np-mark-reminder', 'np-summary-time', 'np-preset-note'],
      attendance: ['s-att-target', 's-aim-kind', 's-aim-count', 's-aim-by', 's-aim-scope'],
      exams: ['s-exam-label', 's-exam-date'],
      data: ['settings-sync-text', 'settings-cloud-size', 'settings-last-backup', 'import-file-input', 's-photo-reading', 's-usage'],
    };
    for (const [key, ids] of Object.entries(where)) for (const id of ids) {
      expect(await page.locator(`#${id}`).count(), id).toBe(1);
      expect(await page.locator(`#st-${key} #${id}`).count(), `${id} in ${key}`).toBe(1);
    }
    const ids = await page.evaluate(() => [...document.querySelectorAll('#page-settings [id]')].map((e) => e.id));
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('a row opens its section above the tab bar; Done and Escape close it and give focus back', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'attendance');
    await expect(page.locator('.st-sec:visible')).toHaveCount(1);
    expect(await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight - 12)!.closest('#st-attendance'))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.st-sec:visible')).toHaveCount(0);
    await expect(row(page, 'attendance')).toBeFocused();
    await openRow(page, 'help');
    await page.locator('#st-help .st-done').click();
    await expect(row(page, 'help')).toBeFocused();
    await page.locator('.st-me-edit').click();
    await expect(page.locator('#st-profile')).toBeVisible();
    await page.mouse.click(196, 20); // outside the sheet
    await expect(page.locator('.st-me-edit')).toBeFocused();
  });

  test('the page behind an open section can not be reached', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'exams');
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      expect(await page.evaluate(() => { const a = document.activeElement; return !a || a === document.body || !!a.closest('#st-exams'); }), `Tab ${i + 1}`).toBe(true);
    }
  });

  test('typed, then Done at once: saved', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.locator('.st-me-edit').click();
    await page.locator('#s-name').fill('Meera');
    await page.evaluate(() => (window as any).closeSettingsSection());
    expect((await stored(page, 'cos_profile')).name).toBe('Meera');
    await expect(page.locator('.st-me-name')).toHaveText('Meera');
  });

  test('typed, then another tab at once: saved, and nothing stays locked', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.locator('.st-me-edit').click();
    await page.locator('#s-name').fill('Meera');
    await page.evaluate(() => (window as any).navigate('dashboard'));
    expect((await stored(page, 'cos_profile')).name).toBe('Meera');
    expect(await page.evaluate(() => [document.body.classList.contains('st-open'), document.querySelector('.bottom-nav')!.matches('[inert]'), document.querySelectorAll('.app-shell [inert]').length])).toEqual([false, false, 0]);
    await page.evaluate(() => (window as any).navigate('settings'));
    await expect(page.locator('.st-sec:visible')).toHaveCount(0);
  });

  test('a redraw (a sync arriving) keeps the open section, the typing and the scroll', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'reminders');
    await page.locator('#st-reminders').evaluate((e) => { e.scrollTop = 60; });
    const top = await page.locator('#st-reminders').evaluate((e) => e.scrollTop);
    await page.evaluate(() => (window as any).navigate('settings'));
    await expect(page.locator('#st-reminders')).toBeVisible();
    expect(await page.locator('#st-reminders').evaluate((e) => e.scrollTop)).toBe(top);
    expect(await page.evaluate(() => document.querySelector('.st-home')!.matches('[inert]'))).toBe(true);
    await page.keyboard.press('Escape');
    await page.locator('.st-me-edit').click();
    await page.locator('#s-college').fill('Half typed coll');
    await page.waitForTimeout(80);
    await page.evaluate(() => (window as any).navigate('settings'));
    await expect(page.locator('#s-college')).toHaveValue('Half typed coll');
    await expect(page.locator('#st-profile')).toBeVisible();
  });

  test('a pop-up opened from a section is on top, and closing it leaves the section open', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'attendance');
    await page.evaluate(() => (window as any).showBaselineModal());
    await expect(page.locator('.modal-backdrop')).toBeVisible();
    expect(await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, innerHeight / 2)!.closest('.modal-backdrop'))).toBe(true);
    await page.evaluate(() => document.querySelector('.modal-backdrop')!.remove());
    await expect(page.locator('#st-attendance')).toBeVisible();
  });

  test('links from other screens open the right section', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.evaluate(() => { (window as any).navigate('dashboard'); (window as any).openCountdownSettings(); });
    await expect(page.locator('#s-exam-label')).toBeFocused();
    await expect(page.locator('#st-exams')).toBeVisible();
    await page.evaluate(() => { (window as any).navigate('dashboard'); (window as any).openCollegePortal(); });
    await expect(page.locator('#nc-wa-url')).toBeFocused();
    for (const [old, now] of [['classes', 'attendance'], ['about', 'help'], ['danger', 'data']]) {
      await page.evaluate((k) => (window as any).settingsJump(k), old);
      await expect(page.locator(`#st-${now}`)).toBeVisible();
      await expect(page.locator('.st-sec:visible')).toHaveCount(1);
    }
  });
});

// ── Reminders and Attendance ──────────────────────────────────────────
// A stand-in Notification: Safari's engine ignores a changed `permission` on the real one.
const permission = (page: Page, value: string) => page.addInitScript((v) => {
  class Fake { static permission = v; static requestPermission = async () => v; close() {} }
  Object.defineProperty(window, 'Notification', { configurable: true, writable: true, value: Fake });
}, value);

test.describe('Reminders and Attendance', () => {
  test.use({ viewport: PHONE });

  test('the line moves by one, saves, and stops at 50 and 100', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'attendance');
    const sec = page.locator('#st-attendance');
    for (let i = 0; i < 6; i++) await sec.getByRole('button', { name: 'Raise the line' }).click();
    await expect(page.locator('#s-att-target')).toHaveValue('81');
    await expect.poll(() => page.evaluate(() => localStorage.getItem('cos_att_target'))).toBe('81');
    await expect(row(page, 'attendance').locator('.st-val')).toHaveText('Above 81%');
    await page.evaluate(() => (window as any).stepAttendanceLine(99));
    await expect(page.locator('#s-att-target')).toHaveValue('100');
    await expect(sec.getByRole('button', { name: 'Raise the line' })).toBeDisabled();
    await page.evaluate(() => (window as any).stepAttendanceLine(-99));
    await expect(page.locator('#s-att-target')).toHaveValue('50');
    await expect(sec.getByRole('button', { name: 'Lower the line' })).toBeDisabled();
    expect(await stored(page, 'cos_profile')).toMatchObject(PROFILE);
  });

  test('typing a line still works, and a line out of range goes back to 75 on screen too', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'attendance');
    const line = page.locator('#s-att-target');
    await line.fill('80'); await line.blur();
    expect(await page.evaluate(() => localStorage.getItem('cos_att_target'))).toBe('80');
    await line.fill('20'); await line.blur();
    expect(await page.evaluate(() => localStorage.getItem('cos_att_target'))).toBe('75');
    await expect(line).toHaveValue('75');
  });

  test('the note counts the subjects above the line, and follows it', async ({ page }) => {
    await page.clock.install({ time: new Date(MESSY_AT) });
    await openSettings(page, { ...MESSY_DESK, ...MESSY_FLAGS });
    const note = page.locator('#s-att-note');
    await openRow(page, 'attendance');
    // The Subjects page calls four of the nine Safe at 75%.
    await expect(note).toHaveText('4 of 9 subjects are above this now');
    await page.evaluate(() => (window as any).stepAttendanceLine(99));
    await expect(note).toHaveText('0 of 9 subjects are above this now');
    // One subject with its own line of 60%, which it is above.
    await page.locator('#st-attendance summary').click();
    const own = page.locator('.s-aim-subj').first();
    await own.fill('60'); await own.blur();
    await expect(note).toHaveText('1 of 9 subjects are above their line now');
  });

  test('stepping past a subject’s own line never clears it', async ({ page }) => {
    await page.clock.install({ time: new Date(MESSY_AT) });
    await openSettings(page, { ...MESSY_DESK, ...MESSY_FLAGS, cos_att_target: '75' });
    await openRow(page, 'attendance');
    await page.locator('#st-attendance summary').click();
    const box = page.locator('.s-aim-subj').first();
    await box.fill('80'); await box.blur();
    const own = () => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cos_aims') || '{}').subjects || {}));
    await expect.poll(own).toContain(80);
    for (let i = 0; i < 6; i++) await page.locator('#st-attendance').getByRole('button', { name: 'Raise the line' }).click();
    // Redrawn on the way (a sync arriving), then saved.
    await page.evaluate(() => (window as any).closeSettingsSection());
    expect(await page.evaluate(() => localStorage.getItem('cos_att_target'))).toBe('81');
    expect(await own()).toContain(80);
  });

  test('no marks yet: the note says what to do', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'attendance');
    await expect(page.locator('#s-att-note')).toHaveText('Mark a few classes to see where you stand');
  });

  for (const [value, words] of [['denied', 'Blocked'], ['default', 'Not on yet'], ['granted', 'Balanced']] as const) {
    test(`reminders that are ${value} read "${words}" on the home`, async ({ page }) => {
      await permission(page, value);
      await openSettings(page, { cos_profile: PROFILE });
      await expect(row(page, 'reminders').locator('.st-val')).toHaveText(words);
      const hint = page.locator('#st-notif-hint');
      if (value === 'granted') {
        await expect(hint).toHaveCount(0);
        await openRow(page, 'reminders');
        await page.locator('#np-class-reminders').selectOption('30_min');
        await expect(row(page, 'reminders').locator('.st-val')).toHaveText('Custom');
      } else {
        await expect(hint).toContainText(value === 'denied' ? 'Your browser is blocking reminders' : 'Reminders aren’t on yet');
        await expect(hint.locator('button')).toHaveText(value === 'denied' ? 'Check again' : 'Turn on');
      }
    });
  }
});

// ── Themes ────────────────────────────────────────────────────────────
test.describe('Themes', () => {
  test.use({ viewport: PHONE });
  const NAMES = { terracotta: 'Highlighter', rose: 'Old Campus', lavender: 'Campus Sunset', apricot: 'Lo-fi' };

  for (const mode of ['Light', 'Dark']) test(`each picture has its Theme's real ${mode} colours`, async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'look');
    await page.locator('#st-look .look-mode', { hasText: mode }).click();
    const rgb = (s: string) => page.evaluate((c) => { const d = document.createElement('i'); d.style.color = c; document.body.append(d); const v = getComputedStyle(d).color; d.remove(); return v; }, s);
    for (const [accent, name] of Object.entries(NAMES)) {
      const pic = page.getByRole('button', { name, exact: true });
      await pic.click();
      await expect(pic).toHaveAttribute('aria-pressed', 'true');
      await expect(page.locator('html')).toHaveAttribute('data-accent', accent);
      await expect(row(page, 'look').locator('.st-val')).toHaveText(name);
      const real = await page.evaluate(() => { const s = getComputedStyle(document.body); return ['--c2-bg', '--c2-ink', '--c2-now', '--c2-acc'].map((v) => s.getPropertyValue(v).trim()); });
      const shown = await pic.evaluate((b) => { const s = getComputedStyle(b); return ['--p', '--i', '--n', '--a'].map((v) => s.getPropertyValue(v).trim()); });
      for (let i = 0; i < 4; i++) expect(await rgb(shown[i]), `${name} ${['page', 'ink', 'now', 'accent'][i]}`).toBe(await rgb(real[i]));
      expect((await pic.evaluate((b) => getComputedStyle(b.querySelector('.swatch-name')!).fontWeight))).toBe({ terracotta: '700', rose: '600', lavender: '650', apricot: '500' }[accent]);
    }
  });

  test('each picture says DSA, and Auto follows the phone', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE, cos_theme: 'paper-slate' });
    await openRow(page, 'look');
    await expect(page.locator('#st-look .palette-swatch .look-now')).toHaveCount(4);
    for (const t of await page.locator('#st-look .palette-swatch .look-now').allTextContents()) expect(t).toMatch(/In class\s*DSA/);
    await page.locator('#st-look .look-mode', { hasText: 'Auto' }).click();
    await expect(page.locator('#st-look .look-mode', { hasText: 'Auto' })).toHaveAttribute('aria-pressed', 'true');
    const bg = () => page.locator('#st-look .palette-swatch').first().evaluate((b) => getComputedStyle(b).backgroundColor);
    await page.emulateMedia({ colorScheme: 'light' });
    const light = await bg();
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect.poll(bg).not.toBe(light);
  });
});

test.describe('Words and names', () => {
  test.use({ viewport: PHONE });

  // Was a source-text check (verify_settings_labels.mjs); this reads what a screen reader gets.
  test('every control has a name', async ({ page }) => {
    await page.clock.install({ time: new Date(MESSY_AT) });
    await openSettings(page, { ...MESSY_DESK, ...MESSY_FLAGS });
    const nameless = await page.evaluate(() => [...document.querySelectorAll<HTMLInputElement>('#page-settings :is(input:not([hidden]), select, textarea, button)')]
      .filter((e) => !(e.getAttribute('aria-label') || [...(e.labels || [])].map((l) => l.textContent).join('') || (e.tagName === 'BUTTON' && e.textContent))?.trim())
      .map((e) => e.id || e.outerHTML.slice(0, 80)));
    expect(nameless).toEqual([]);
    for (const [name, id] of [['Exam date', 's-exam-date'], ['Classes', 'np-class-reminders'], ['Due tasks', 'np-task-upcoming'], ['Late tasks', 'np-task-overdue'], ['Low attendance', 'np-attendance-alerts'], ['Gentle nudges', 'np-ongoing-nudges'], ['Daily briefing', 'np-summary-time']]) {
      await expect(page.locator(`#page-settings label[for="${id}"]`)).toHaveText(name);
    }
  });

  test('each Clear row says what it removes, and reminders say when they start', async ({ page }) => {
    await permission(page, 'default');
    await openSettings(page, { cos_profile: PROFILE });
    await expect(page.locator('#st-subjects .is-danger')).toHaveText('Clear timetableAsks first. Attendance marks and tasks stay.');
    await expect(page.locator('#st-data .is-danger')).toHaveText('Clear my tasksAsks first. This can’t be undone.');
    await expect(page.locator('#st-notif-hint')).toContainText('They start once you turn them on.');
  });
});

// ── Never a frozen app or a dead button ───────────────────────────────
test.describe('Nothing stays locked', () => {
  test.use({ viewport: PHONE });
  const locked = (page: Page) => page.evaluate(() => document.body.classList.contains('st-open') || !!document.querySelector('.bottom-nav[inert], #page-dashboard[inert]'));
  const hit = (page: Page, sel: string) => page.locator(sel).evaluate((e) => { const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!t && (t === e || e.contains(t)); });

  test('leaving for Today while it asks for a date unlocks Today', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.evaluate(() => { (window as any).navigate('dashboard'); });
    await page.waitForTimeout(80);
    await page.evaluate(() => { const i = document.createElement('input'); i.type = 'date'; i.id = 'quick-add-date'; document.getElementById('page-dashboard')!.append(i); (window as any).navigate('settings'); });
    await openRow(page, 'exams');
    expect(await locked(page)).toBe(true);
    await page.evaluate(() => (window as any).navigate('dashboard'));
    expect(await locked(page)).toBe(false);
  });

  test('a held redraw of Today does not close the section being used', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.evaluate(() => (window as any).navigate('dashboard'));
    await page.waitForTimeout(80);
    // Today is asking for a date, so its next redraw is held until a field is left.
    await page.evaluate(() => { const i = document.createElement('input'); i.type = 'date'; i.id = 'quick-add-date'; document.getElementById('page-dashboard')!.append(i); (window as any).navigate('dashboard'); (window as any).navigate('settings'); });
    await openRow(page, 'reminders');
    await page.evaluate(() => document.getElementById('quick-add-date')!.remove());
    await page.locator('#np-summary-time').focus();
    await page.locator('#np-summary-time').blur();
    await page.waitForTimeout(600);
    await expect(page.locator('#st-reminders')).toBeVisible();
    expect(await locked(page)).toBe(true);
  });

  test('the class sheet opened over a section works, and Escape closes one thing at a time', async ({ page }) => {
    await page.clock.install({ time: new Date(MESSY_AT) });
    await openSettings(page, { ...MESSY_DESK, ...MESSY_FLAGS });
    await page.evaluate(() => (window as any).navigate('dashboard'));
    const open = page.locator('#page-dashboard [data-c2-open]').first();
    const key = await open.evaluate((e) => (e as HTMLElement).dataset.c2Open || e.closest('[data-row]')?.getAttribute('data-row'));
    await page.evaluate((k) => (window as any).openClassSheet(k), key);
    await expect(page.locator('#c2-sheet')).toBeVisible();
    await page.keyboard.press('Escape');
    await page.evaluate(() => (window as any).navigate('settings'));
    await openRow(page, 'data');
    await page.evaluate((k) => (window as any).openClassSheet(k), key);
    await page.waitForTimeout(450);
    expect(await page.locator('#c2-sheet').evaluate((e) => (e as HTMLElement).inert)).toBe(false);
    expect(await hit(page, '#c2-sheet .c2-x')).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('body')).not.toHaveClass(/c2-sheeted/);
    await expect(page.locator('#st-data')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.st-sec:visible')).toHaveCount(0);
    expect(await locked(page)).toBe(false);
  });

  test('Past semesters stays usable through a redraw, and Escape closes it before the section', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'subjects');
    await page.evaluate(() => (window as any).showSemesterHistory());
    const dlg = page.locator('dialog.semester-history');
    await page.evaluate(() => (window as any).navigate('settings'));
    await page.waitForTimeout(120);
    expect(await dlg.evaluate((e) => (e as HTMLElement).inert)).toBe(false);
    await page.keyboard.press('Escape');
    await expect(dlg).toHaveCount(0);
    await expect(page.locator('#st-subjects')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.st-sec:visible')).toHaveCount(0);
  });

  test('install and update offers wait while a section is open; the Instagram card comes forward when asked for', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.evaluate(() => {
      for (const [id, cls] of [['install-banner', 'install-banner'], ['update-available-banner', '']]) { const e = document.createElement('div'); e.id = id; e.className = cls; e.innerHTML = '<button>Not now</button>'; if (!cls) e.style.cssText = 'position:fixed;bottom:80px;left:10px;z-index:9999'; document.body.append(e); }
      (window as any).showInAppBanner();
    });
    for (const id of ['install-banner', 'update-available-banner', 'inapp-banner']) await expect(page.locator('#' + id)).toBeVisible();
    await page.evaluate(() => (window as any).openSettingsSection('data'));
    for (const id of ['install-banner', 'update-available-banner', 'inapp-banner']) await expect(page.locator('#' + id)).toBeHidden();
    await page.evaluate(() => (window as any).askForBrowser());
    await expect(page.locator('#inapp-banner')).toBeVisible();
    await expect(page.locator('.st-sec:visible')).toHaveCount(0);
    await page.locator('#inapp-banner').getByRole('button', { name: 'Not now' }).click();
    await expect(page.locator('#inapp-banner')).toHaveCount(0);
  });

  test('100% shows all three digits', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await openRow(page, 'attendance');
    await page.evaluate(() => (window as any).stepAttendanceLine(99));
    const box = await page.locator('#s-att-target').evaluate((e: HTMLInputElement) => { const c = document.createElement('canvas').getContext('2d')!; const s = getComputedStyle(e); c.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return { has: e.clientWidth, needs: c.measureText('100').width + 3 * parseFloat(s.letterSpacing) }; });
    expect(box.has).toBeGreaterThanOrEqual(Math.floor(box.needs) - 1);
  });

  test('the hints beside each subject follow the line, and resting on a subject’s own line keeps it', async ({ page }) => {
    await page.clock.install({ time: new Date(MESSY_AT) });
    await openSettings(page, { ...MESSY_DESK, ...MESSY_FLAGS, cos_att_target: '75' });
    await openRow(page, 'attendance');
    await page.locator('#st-attendance summary').click();
    const subj = page.locator('.s-aim-subj');
    await subj.first().fill('80'); await subj.first().blur();
    await page.evaluate(() => (window as any).stepAttendanceLine(5));
    await expect(subj.nth(1)).toHaveAttribute('placeholder', '80');
    await expect(page.locator('#st-attendance .st-aim-hint')).toContainText('your 80% line');
    await page.evaluate(() => (window as any).closeSettingsSection());
    expect(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cos_aims')!).subjects))).toContain(80);
  });

  test('"Sign in here" opens the section with the sign-in buttons', async ({ page }) => {
    await openSettings(page, { cos_profile: PROFILE });
    await page.evaluate(() => { (window as any).navigate('dashboard'); (window as any).showMoveDeskModal(); });
    await page.getByRole('button', { name: 'Sign in here' }).click();
    await expect(page.locator('#st-data').getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
    await page.waitForTimeout(200);
    expect(await page.locator('#st-data').evaluate((e) => (e as HTMLElement).inert)).toBe(false);
  });
});

test('on a tablet, a message sits beside the open panel, not on it', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 900 });
  await openSettings(page, { cos_profile: PROFILE });
  await openRow(page, 'data');
  await page.evaluate(() => (window as any).showToast('Backup file downloaded', 'done'));
  await page.waitForTimeout(400);
  const toast = (await page.locator('#toast-container .toast').first().boundingBox())!, sec = (await page.locator('#st-data').boundingBox())!;
  expect(toast.x + toast.width).toBeLessThanOrEqual(sec.x + 1);
});
