import { test, expect, type Page } from '@playwright/test';
import { TIMETABLE } from '../data.js';

// "See an example day" opens the real app filled in for Riya, a made-up student (example-desk.js).
// What must hold: the student's own desk is never touched, nothing is sent anywhere, and nothing
// about Riya comes from a real timetable.

const bar = (page: Page) => page.getByRole('complementary', { name: 'Example desk' });
const today = (page: Page) => page.locator('#page-dashboard');
// Not the two counters of app opens: coming back is one more open.
const saved = (page: Page) => page.evaluate(() => JSON.stringify(Object.entries(localStorage).filter(([k]) => !['cos_usage', 'cos_install_prompt'].includes(k)).sort()));

// A student who closed the welcome and has added nothing yet.
async function emptyDesk(page: Page, at = '2026-12-27T22:30:00+05:30') {   // a Sunday night
  await page.clock.install({ time: new Date(at) });
  await page.addInitScript(() => {
    if (location.search.includes('example')) return;
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /Add timetable/ })).toBeVisible();
}

test('Today opens a filled desk on any day; what is changed there never reaches the student’s own', async ({ page }) => {
  await emptyDesk(page);
  const before = await saved(page);
  await page.getByRole('button', { name: 'See an example day' }).click();
  await expect(bar(page)).toContainText('Nothing is saved.');
  await expect(today(page)).toContainText('Operating Systems');   // Tuesday morning, whatever the real day
  await expect(today(page)).toContainText('SF-32');
  await today(page).getByRole('button', { name: /^Present, mark Operating Systems/ }).click();
  await expect.poll(() => page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cos_attendance')!)).at(-1))).toMatchObject({ OS_1000: 'attended' });
  await page.evaluate(() => sessionStorage.setItem('cos_probe', '1'));
  await bar(page).getByRole('button', { name: 'Close the example' }).click();
  await expect(page.getByRole('button', { name: /Add timetable/ })).toBeVisible();
  expect(await saved(page)).toBe(before);
  expect(await page.evaluate(() => sessionStorage.getItem('cos_probe'))).toBeNull();
});

test('Make it mine goes back to the student’s own desk with the ways to add a timetable open', async ({ page }) => {
  await emptyDesk(page);
  await page.goto('/?example');
  await bar(page).getByRole('button', { name: 'Make it mine' }).click();
  await expect(page.getByRole('dialog', { name: 'How do you want to add it?' })).toBeVisible();
  await expect(bar(page)).toHaveCount(0);
  expect(new URL(page.url()).search).toBe('');
});

// A brand-new student still has the first screen underneath: the choices must never open behind it.
for (const file of ['slow', 'blocked']) test(`Make it mine for a brand-new student, first screen ${file}`, async ({ page }) => {
  await page.goto('/?example');
  await page.route('**/start-link.js', async (r) => { if (file === 'blocked') return r.abort(); await new Promise((ok) => setTimeout(ok, 800)); return r.continue(); });
  await bar(page).getByRole('button', { name: 'Make it mine' }).click();
  await page.getByRole('dialog', { name: 'How do you want to add it?' }).getByRole('button', { name: 'Not now' }).click();   // fails if something covers it
  if (file === 'slow') await expect(page.locator('#onboarding-backdrop.sl')).toHaveJSProperty('inert', false);
  else await expect(page.getByRole('button', { name: /Add timetable/ })).toBeVisible();
  await expect(page.locator('#add-tt-choice-backdrop')).toHaveCount(0);
});

test('nothing leaves the example: no requests, counts, files, sign-in or reminders', async ({ page }) => {
  await page.goto('/?example');
  await expect(today(page)).toContainText('Operating Systems');
  const out = await page.evaluate(async () => {
    const w = window as any, sent = await fetch('https://example.com/', { method: 'POST' }).then(() => 'sent', () => 'stopped');
    localStorage.setItem('cos_usage', '{}');
    return { sent, sdk: await w.cdLoadFirebaseSdk().then(() => 'loaded', () => 'stopped'), files: typeof indexedDB, reminders: typeof Notification, counts: JSON.parse(localStorage.getItem('cos_usage')!).optOut, sw: w.cdExample };
  });
  expect(out).toEqual({ sent: 'stopped', sdk: 'stopped', files: 'undefined', reminders: 'undefined', counts: true, sw: true });
  let picker = false; page.on('filechooser', () => { picker = true; });
  await page.evaluate(() => { const b = document.createElement('button'); b.textContent = 'held'; b.setAttribute('onclick', 'exportData()'); document.body.append(b); b.click(); });
  await expect(bar(page)).toContainText('Not in the example.');
  await page.evaluate(() => { const i = document.createElement('input'); i.type = 'file'; i.click(); });
  expect(picker).toBe(false);
});

test('Riya is invented: no class, teacher or batch from the college timetable in data.js', async ({ page }) => {
  await page.goto('/?example');
  const week = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_custom_timetable')!));
  const all = await page.evaluate(() => JSON.stringify(Object.entries(localStorage)));
  const real = Object.entries(TIMETABLE as Record<string, any[]>).flatMap(([d, list]) => list.filter((c) => !c.isBreak).map((c) => ({ ...c, d })));
  expect(real.length).toBeGreaterThan(5);
  for (const c of real) {
    for (const name of String(c.teacher).split('/').map((t) => t.trim()).filter((t) => t.length > 3 && t !== 'Faculty')) expect(all).not.toContain(name);
    expect((week[c.d] || []).filter((r: any) => r.time === c.time && r.code === c.code), `${c.subject} at ${c.time}`).toHaveLength(0);
  }
  for (const list of Object.values(week) as any[][]) for (const c of list) expect(c.teacher).toBeUndefined();
});

test('without its file the page opens as usual, with nothing of Riya', async ({ page }) => {
  await page.route('**/example-desk.js*', (r) => r.abort());
  await page.goto('/?example');
  await expect(page.locator('#onboarding-backdrop')).toBeVisible();
  expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage)))).not.toContain('Riya');
});
