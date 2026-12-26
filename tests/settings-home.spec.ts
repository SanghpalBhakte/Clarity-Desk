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
