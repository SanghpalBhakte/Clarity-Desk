import { test, expect, type Browser, type Page } from '@playwright/test';

// One desk through a whole term of real changes (#560, part of #555).
// Every expected number below is worked out by hand from the ERP rule, not
// read from the app: Your count = the newest ERP scan, plus every class
// Marked after its Figures up to day. Held = Present + Absent. The overall
// line on Subjects rounds down. Each check is made after a reload.
//
// The desk, October 2026 (Mon 12 = week 1):
//   Discrete Mathematics (DM)  CD101  Mon, Wed, Fri 09:00
//   Computer Networks    (CN)  CD102  Tue, Thu 10:00
//   Applied Statistics   (AS)  CD103  Mon 11:00

const J = (v: unknown) => JSON.stringify(v);
const IST = (day: string, time: string) => new Date(`${day}T${time}:00+05:30`);
const DM = 'Discrete Mathematics', CN = 'Computer Networks', AS = 'Applied Statistics';
const cls = (subject: string, code: string, time: string, end: string) => ({ subject, code, time, end, type: 'Lecture' });
const TIMETABLE = {
  0: [], 6: [],
  1: [cls(DM, 'CD101', '09:00', '10:00'), cls(AS, 'CD103', '11:00', '12:00')],
  2: [cls(CN, 'CD102', '10:00', '11:00')],
  3: [cls(DM, 'CD101', '09:00', '10:00')],
  4: [cls(CN, 'CD102', '10:00', '11:00')],
  5: [cls(DM, 'CD101', '09:00', '10:00')],
};
const DESK = {
  cos_onboarding_dismissed: 'true',
  cos_onboarding_done: '1',
  cos_notified_history: J({ onb_tt_day: '2026-10-01' }),
  cos_att_v2_state: J({ mode: 'v2', decidedAt: '2026-10-01T00:00:00Z' }),
  // The class-reminder offer after the first mark is not part of this test.
  cos_push_device: J({ prompted: true }),
  cos_timetable_choice: J('custom'),
  cos_custom_timetable: J(TIMETABLE),
};
const erp = (subject: string, code: string, present: number, absent: number) =>
  ({ subject, code, present, absent, leave: 0, notEntered: 0, totalSessions: 60 });

type Totals = Record<string, [number, number]>;   // subject -> [attended, held]

const seed = (d: Record<string, string>) => {
  if (sessionStorage.getItem('__seeded')) return;
  sessionStorage.setItem('__seeded', '1');
  for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v);
};

async function ready(page: Page) {
  await page.waitForFunction(() => typeof (window as any).navigate === 'function'
    && typeof (window as any).showAttendanceScanReviewModal === 'function');
}

// Moves the clock and reloads, as a student opening the app on that day.
async function at(page: Page, day: string, time: string) {
  await page.clock.setSystemTime(IST(day, time));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready(page);
}

// Every subject's "N of M attended" and the overall line, after a reload.
// Subjects in `gone` must have no card.
async function expectTotals(page: Page, totals: Totals, gone: string[] = [], { overall = true } = {}) {
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready(page);
  for (const [name, [a, h]] of Object.entries(totals)) {
    // From another page each time, so the last subject's page is gone.
    await page.evaluate(() => (window as any).navigate('dashboard'));
    await page.evaluate((n) => (window as any).openSubjectHub(n), name);
    await expect(page.locator('.hub-title:visible')).toHaveText(name);
    await expect(page.locator('.hub-tally:visible'), name).toHaveText(`${a} of ${h} attended`);
  }
  const sum = Object.values(totals).reduce((s, [a, h]) => [s[0] + a, s[1] + h], [0, 0]);
  await page.evaluate(() => (window as any).closeSubjectHub());
  const list = page.locator('#page-subjects');
  if (overall) await expect(list).toContainText(`${Math.floor((sum[0] / sum[1]) * 100)}% overall`);
  for (const name of gone) await expect(list.getByText(name, { exact: true })).toHaveCount(0);
}

const marks = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('cos_attendance') || '{}'));

// Marks one class on today's timetable through its button, takes it back
// with Undo (the mark must be gone), then marks it again.
async function mark(page: Page, subject: string, status: 'Present' | 'Absent') {
  await page.evaluate(() => (window as any).navigate('timetable'));
  const verb = status === 'Present' ? 'attended' : 'skipped';
  const button = page.getByRole('button', { name: `${status}, mark ${subject} as ${verb}` });
  const before = await marks(page);
  // Only this mark's toast on screen, so Undo is the one for this mark.
  await page.evaluate(() => document.querySelectorAll('#toast-container > *').forEach((t) => t.remove()));
  // Each tap at a person's pace: renderPage skips a second redraw within 50 ms.
  await page.waitForTimeout(100);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
  await page.waitForTimeout(100);
  await page.locator('#toast-container .toast-action', { hasText: 'Undo' }).click();
  await expect(button).toHaveAttribute('aria-pressed', 'false');
  expect(await marks(page), `Undo after ${subject} ${status}`).toEqual(before);
  await page.waitForTimeout(100);
  await button.click();
  await expect(button).toHaveAttribute('aria-pressed', 'true');
}

async function scan(page: Page, rows: object[], upTo: string) {
  await page.evaluate((r) => (window as any).showAttendanceScanReviewModal(r), rows);
  await page.locator('#ab-review-figures-up-to').fill(upTo);
  await page.getByRole('button', { name: /Save All Baselines/ }).click();
}

// The class form: a new class (idx null) or an edit of one already there.
async function saveClass(page: Page, d: number, idx: number | null, fields: Record<string, string>) {
  await page.evaluate(([x, i]) => (window as any).showTimetableEntryModal(x, i), [d, idx]);
  const modal = page.locator('#tt-entry-modal-backdrop');
  for (const [id, v] of Object.entries(fields)) await modal.locator(`#tte-${id}`).fill(v);
  await modal.getByRole('button', { name: 'Save Class' }).click();
  await expect(modal).toBeHidden();
}

// "Declutter my desk": preview, then Clean up.
async function cleanUp(page: Page) {
  await page.evaluate(() => (window as any).showDeclutterDeskModal());
  await page.locator('#declutter-modal-backdrop button', { hasText: 'See what changes' }).click();
  await page.locator('#declutter-modal-backdrop button', { hasText: 'Clean up' }).click();
  await expect(page.locator('#declutter-modal-backdrop')).toHaveCount(0);
}

// Device 1 signs in to an account with no cloud copy yet and writes its desk up.
async function pushToCloud(page: Page) {
  await fakeCloud(page, null);
  await page.evaluate(() => localStorage.setItem('cos_cloud_signed_in', 'true'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready(page);
  await page.waitForFunction(() => (window as any).__cloud && (window as any).__cloud.attendance, null, { timeout: 15_000 });
  return page.evaluate(() => (window as any).__cloud);
}

async function confirm(page: Page, button: string) {
  await page.locator('#app-confirm-backdrop').getByRole('button', { name: button }).click();
}

// ── The cloud copy: a fake Firebase holding one doc in memory ──────────
// Device 1 starts with no doc, so it writes its desk up (set with merge);
// device 2 starts empty and reads that doc.
const FAKE_FIREBASE = (start: unknown) => `
(() => {
  const DEL = { __del: true };
  const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
  const merge = (t, s) => { for (const k of Object.keys(s)) { if (s[k] && s[k].__del) delete t[k]; else if (isObj(s[k]) && isObj(t[k])) merge(t[k], s[k]); else t[k] = JSON.parse(JSON.stringify(s[k] ?? null)); } return t; };
  window.__cloud = ${J(start)};
  const noop = () => {};
  const snap = () => window.__cloud
    ? { exists: true, data: () => JSON.parse(JSON.stringify(window.__cloud)), metadata: { hasPendingWrites: false, fromCache: false } }
    : { exists: false, data: () => undefined, metadata: { hasPendingWrites: false, fromCache: false } };
  const ref = {
    get: () => Promise.resolve({ exists: false }),
    set: (p) => { window.__cloud = merge(window.__cloud || {}, p); window.__cloudWrites = (window.__cloudWrites || 0) + 1; return Promise.resolve(); },
    update: () => Promise.resolve(),
    onSnapshot: (opts, cb) => { setTimeout(() => cb(snap()), 50); return noop; },
    collection: () => ({ doc: () => ref })
  };
  const firestore = () => ({ settings: noop, collection: () => ({ doc: () => ref }), enablePersistence: () => Promise.resolve(), batch: () => ({ set: noop, delete: noop, commit: () => Promise.resolve() }) });
  firestore.FieldValue = { delete: () => DEL, serverTimestamp: () => 'ts' };
  firestore.FieldPath = function () {};
  const user = { uid: 'u-term', email: 'student@example.test', displayName: 'Student', providerData: [] };
  const authObj = new Proxy({
    currentUser: user,
    getRedirectResult: () => Promise.resolve(null),
    onAuthStateChanged: (cb) => { setTimeout(() => cb(user), 30); return noop; },
    isSignInWithEmailLink: () => false
  }, { get: (t, k) => (k in t ? t[k] : () => Promise.resolve(null)) });
  const auth = () => authObj;
  auth.GoogleAuthProvider = function () {};
  window.firebase = { apps: [], initializeApp: function () { this.apps.push({}); }, auth, firestore };
})();
`;

async function fakeCloud(page: Page, start: unknown) {
  // Later routes win: the catch-all first, then the fake app script.
  await page.route(/gstatic\.com\/firebasejs\/.*\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.route(/gstatic\.com\/firebasejs\/.*firebase-app-compat\.js/, (r) => r.fulfill({ contentType: 'text/javascript', body: FAKE_FIREBASE(start) }));
}

async function secondDevice(browser: Browser, viewport: { width: number; height: number }, cloud: unknown, now: Date) {
  const context = await browser.newContext({ viewport, timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.clock.install({ time: now });
  await fakeCloud(page, cloud);
  await page.addInitScript(seed, {
    cos_onboarding_dismissed: 'true',
    cos_onboarding_done: '1',
    cos_notified_history: J({ onb_tt_day: '2026-10-01' }),
    cos_push_device: J({ prompted: true }),
    cos_cloud_signed_in: 'true',
  });
  await page.goto('/');
  await ready(page);
  await page.waitForFunction(() => !!localStorage.getItem('cos_attendance_baseline') && !!localStorage.getItem('cos_attendance'));
  return { context, page };
}

for (const [size, viewport] of [['phone', { width: 393, height: 852 }], ['laptop', { width: 1280, height: 800 }]] as const) {
  test.describe(`whole term on a ${size}`, () => {
    // No service worker: it would serve the real Firebase from its cache, past the fake.
    test.use({ viewport, timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });

    test('every total stays right through edits, rescans, cleanup, restore and a second device', async ({ page, browser }) => {
      test.setTimeout(300_000);

      // ── 1. Timetable saved, ERP scan up to Sunday, a week of marks ──
      await page.clock.install({ time: IST('2026-10-12', '08:00') });
      await page.addInitScript(seed, DESK);
      await page.goto('/');
      await ready(page);
      await scan(page, [erp(DM, 'CD101', 20, 6), erp(CN, 'CD102', 12, 4), erp(AS, 'CD103', 8, 2)], '2026-10-11');
      await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
      await expectTotals(page, { [DM]: [20, 26], [CN]: [12, 16], [AS]: [8, 10] });   // 40/52 = 76.9%

      await at(page, '2026-10-12', '18:00'); await mark(page, DM, 'Present'); await mark(page, AS, 'Absent');
      await at(page, '2026-10-13', '18:00'); await mark(page, CN, 'Present');
      await at(page, '2026-10-14', '18:00'); await mark(page, DM, 'Absent');
      await at(page, '2026-10-15', '18:00'); await mark(page, CN, 'Present');
      await at(page, '2026-10-16', '18:00'); await mark(page, DM, 'Present');
      // DM 20+2 / 26+3, CN 12+2 / 16+2, AS 8 / 10+1: 44/58 = 75.9%
      await expectTotals(page, { [DM]: [22, 29], [CN]: [14, 18], [AS]: [8, 11] });

      // ── 2. Timetable changes: history already marked never moves ────
      await at(page, '2026-10-17', '10:00');
      // Edit: Thursday's Computer Networks moves to 11:15.
      await saveClass(page, 4, 0, { time: '11:15', end: '12:15' });
      // Replace: Wednesday's Discrete Mathematics is deleted and added back at 14:00.
      await page.evaluate(() => (window as any).deleteTimetableEntry(3, 0));
      await confirm(page, 'Delete');
      await saveClass(page, 3, null, { subject: DM, code: 'CD101', time: '14:00', end: '15:00' });
      await expectTotals(page, { [DM]: [22, 29], [CN]: [14, 18], [AS]: [8, 11] });

      // Extra class: a Saturday make-up Discrete Mathematics, Present.
      await page.evaluate((n) => (window as any).showAddExtraClassModal(n), DM);
      const extra = page.locator('#extra-class-backdrop');
      await extra.locator('#xc-date').fill('2026-10-17');
      await extra.locator('#xc-time').fill('09:00');
      await extra.locator('#xc-status').selectOption('attended');
      await extra.getByRole('button', { name: 'Add class' }).click();
      await expect(extra).toHaveCount(0);
      await expectTotals(page, { [DM]: [23, 30], [CN]: [14, 18], [AS]: [8, 11] });

      // Remove a subject: Applied Statistics is dropped, and leaves the overall.
      await page.evaluate(() => (window as any).navigate('subjects'));
      await page.evaluate((n) => (window as any).deleteSubjectCard(n), AS);
      await confirm(page, 'Delete');
      await page.locator('#app-confirm-backdrop').getByRole('button', { name: /Cancel|No|Keep/ }).first().click();
      // DM 23/30 + CN 14/18 = 37/48 = 77.1%
      await expectTotals(page, { [DM]: [23, 30], [CN]: [14, 18] }, [AS]);

      // Week 2 on the new timetable.
      await at(page, '2026-10-20', '18:00'); await mark(page, CN, 'Present');
      await at(page, '2026-10-21', '18:00'); await mark(page, DM, 'Present');   // the new 14:00 class
      await at(page, '2026-10-22', '18:00'); await mark(page, CN, 'Absent');    // the moved 11:15 class
      await at(page, '2026-10-23', '18:00'); await mark(page, DM, 'Present');
      // DM 25/32, CN 15/20: 40/52 = 76.9%
      await expectTotals(page, { [DM]: [25, 32], [CN]: [15, 20] }, [AS]);

      // ── 3. Rescans ───────────────────────────────────────────────────
      // Newer: the ERP up to Friday, where the teacher counted 14 Oct as Present.
      await at(page, '2026-10-24', '10:00');
      await scan(page, [erp(DM, 'CD101', 26, 6), erp(CN, 'CD102', 15, 5)], '2026-10-23');
      await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
      await expectTotals(page, { [DM]: [26, 32], [CN]: [15, 20] }, [AS]);   // 41/52 = 78.8%
      await at(page, '2026-10-26', '18:00'); await mark(page, DM, 'Present');
      await expectTotals(page, { [DM]: [27, 33], [CN]: [15, 20] }, [AS]);   // 42/53 = 79.2%

      // Older-looking: the first screenshot read again. Save keeps what is saved (#541).
      await scan(page, [erp(DM, 'CD101', 20, 6), erp(CN, 'CD102', 12, 4)], '2026-10-11');
      const older = page.locator('#ab-older-scan-backdrop');
      await expect(older).toContainText('2 subjects look older than what you saved');
      await older.getByRole('button', { name: 'Save', exact: true }).click();
      await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
      await expectTotals(page, { [DM]: [27, 33], [CN]: [15, 20] }, [AS]);

      // ── 4. Rescan cleanup: a short-named duplicate merges into its subject ──
      // A timetable rescan read a new Tuesday 14:00 class as "Disc Math" (no
      // code). Cleanup merges it before it is marked; totals do not move.
      // (A class marked before the merge: its own tests below, #565.)
      await at(page, '2026-10-27', '09:00');
      await saveClass(page, 2, null, { subject: 'Disc Math', code: '', time: '14:00', end: '15:00' });
      await cleanUp(page);
      await expectTotals(page, { [DM]: [27, 33], [CN]: [15, 20] }, [AS, 'Disc Math']);
      // The merged class counts for Discrete Mathematics: DM 28/34, CN 15/20 = 43/54 = 79.6%
      await at(page, '2026-10-27', '18:00'); await mark(page, DM, 'Present');
      const MERGED: Totals = { [DM]: [28, 34], [CN]: [15, 20] };
      await expectTotals(page, MERGED, [AS, 'Disc Math']);

      // ── 5. Backup → wipe → restore ───────────────────────────────────
      await page.evaluate(() => (window as any).navigate('settings'));
      const download = page.waitForEvent('download');
      await page.getByRole('button', { name: /Export Desk Backup/ }).click();
      const file = await (await download).path();
      await page.evaluate((d) => { localStorage.clear(); for (const [k, v] of Object.entries(d)) localStorage.setItem(k, v as string); }, {
        cos_onboarding_dismissed: 'true', cos_onboarding_done: '1', cos_push_device: J({ prompted: true }),
      });
      await page.reload({ waitUntil: 'domcontentloaded' });
      await ready(page);
      expect(await marks(page)).toEqual({});
      await page.evaluate(() => (window as any).navigate('settings'));
      await page.setInputFiles('#import-file-input', file!);
      await page.waitForFunction(() => !!localStorage.getItem('cos_attendance_baseline') && !!localStorage.getItem('cos_attendance'));
      await expectTotals(page, MERGED, [AS, 'Disc Math']);

      // ── Cloud copy → second device ───────────────────────────────────
      const cloud = await pushToCloud(page);
      const two = await secondDevice(browser, viewport, cloud, IST('2026-10-27', '19:00'));
      try {
        // Each subject's tally. The overall waits on #566 (the deleted subject
        // comes back there), which has its own test below.
        await expectTotals(two.page, MERGED, ['Disc Math'], { overall: false });
      } finally {
        await two.context.close();
      }
    });
  });
}

// Small desks for single cases. A known gap is written with the right
// numbers and marked test.fail until it is fixed; when a fix lands, its
// test starts passing, Playwright reports that, and the test.fail line goes.
test.describe('small desks', () => {
  test.use({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Kolkata', serviceWorkers: 'block' });

  async function open(page: Page) {
    await page.clock.install({ time: IST('2026-10-27', '08:00') });
    await page.addInitScript(seed, DESK);
    await page.goto('/');
    await ready(page);
    await scan(page, [erp(DM, 'CD101', 20, 6), erp(CN, 'CD102', 12, 4), erp(AS, 'CD103', 8, 2)], '2026-10-25');
    await expect(page.locator('#ab-review-modal-backdrop')).toHaveCount(0);
  }

  // A timetable rescan read Tuesday 14:00 as "Disc Math" (no code), and it
  // was marked Present before Declutter merged it.
  async function markedThenMerged(page: Page) {
    await open(page);
    await saveClass(page, 2, null, { subject: 'Disc Math', code: '', time: '14:00', end: '15:00' });
    await at(page, '2026-10-27', '18:00'); await mark(page, 'Disc Math', 'Present');
    await mark(page, CN, 'Present');
    await cleanUp(page);
  }

  test('#565: a class marked before Declutter merges it keeps its mark in the subject', async ({ page }) => {
    await markedThenMerged(page);
    // DM 20+1 / 26+1, CN 13/17, AS 8/10
    await expectTotals(page, { [DM]: [21, 27], [CN]: [13, 17], [AS]: [8, 10] }, ['Disc Math']);
  });

  test('#565: bringing back the earlier setup brings back the Disc Math card and its mark', async ({ page }) => {
    await markedThenMerged(page);
    await page.evaluate(() => (window as any).showRestoreDeskModal());
    await page.getByRole('button', { name: /Confirm & Restore Desk/ }).click();
    await expect(page.locator('#restore-desk-backdrop')).toHaveCount(0);
    await expectTotals(page, { 'Disc Math': [1, 1], [DM]: [20, 26], [CN]: [13, 17], [AS]: [8, 10] });
  });

  test('#565: a replaced class keeps its own subject through Declutter (#542)', async ({ page }) => {
    await open(page);
    // Monday 26 Oct: Applied Statistics marked Absent, then replaced by Economics.
    await at(page, '2026-10-26', '18:00'); await mark(page, AS, 'Absent');
    const asEntry = await page.evaluate(() => JSON.parse(localStorage.getItem('cos_mark_subjects') || '{}')['2026-10-26']);
    await page.evaluate(() => (window as any).deleteTimetableEntry(1, 1));
    await confirm(page, 'Delete');
    await saveClass(page, 1, null, { subject: 'Economics', code: 'EC101', time: '11:00', end: '12:00' });
    await saveClass(page, 2, null, { subject: 'Disc Math', code: '', time: '14:00', end: '15:00' });
    await cleanUp(page);
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_mark_subjects') || '{}')['2026-10-26'])).toEqual(asEntry);
    await page.evaluate(() => (window as any).openSubjectHub('Economics'));
    await expect(page.locator('.hub-title:visible')).toHaveText('Economics');
    await expect(page.locator('.hub-tally:visible')).not.toContainText('attended');
  });

  test('#566: a subject deleted on this phone stays deleted on a second device', async ({ page, browser }) => {
    test.fail(true, 'https://github.com/SanghpalBhakte/Clarity-Desk/issues/566');
    await open(page);
    await at(page, '2026-10-27', '18:00'); await mark(page, CN, 'Present');
    await at(page, '2026-10-26', '18:00'); await mark(page, AS, 'Absent');
    await page.evaluate((n) => (window as any).deleteSubjectCard(n), AS);
    await confirm(page, 'Delete');
    await page.locator('#app-confirm-backdrop').getByRole('button', { name: /Cancel|No|Keep/ }).first().click();
    const totals: Totals = { [DM]: [20, 26], [CN]: [13, 17] };
    await expectTotals(page, totals, [AS]);
    const two = await secondDevice(browser, { width: 393, height: 852 }, await pushToCloud(page), IST('2026-10-27', '19:00'));
    try {
      await expectTotals(two.page, totals, [AS]);
    } finally {
      await two.context.close();
    }
  });
});
