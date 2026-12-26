import { test, expect, Page } from '@playwright/test';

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
