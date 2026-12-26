import { test, expect, Page } from '@playwright/test';
import { undo } from './helpers/undo';

// ==================================================================
// Clarity Desk: MOBILE LAYOUT (phone widths)
// ==================================================================
// Regressions found on a real 360px phone (v165):
//  - on every page except Today the topbar was 370px wide, so phones laid
//    the whole app out wider than the screen and zoomed it out;
//  - the attendance pop-ups ("Set your current attendance" and the scan
//    review) pushed their Save button below the visible screen;
//  - timetable cards squeezed the class name beside Present/Absent.
// Run: npm run test:mobile
// ==================================================================

const WIDTHS = [320, 360, 412];
const PAGES = ['dashboard', 'timetable', 'subjects', 'assignments', 'links', 'settings'];
const SCAN_ROWS = [
  { subject: 'Art of Public Speaking', code: 'MGM51OEL115', present: 6, absent: 1, leave: 0, notEntered: 1, totalSessions: 30 },
  { subject: 'Business Management and Financial Accounting', code: 'AID21HSL205', present: 3, absent: 4, leave: 0, notEntered: 0, totalSessions: 60 },
  { subject: 'Community Engagement', code: 'AID21CEP206', present: 13, absent: 5, leave: 0, notEntered: 1, totalSessions: 30 },
  { subject: 'Constitution of India', code: 'MGM56VEL102', present: 10, absent: 4, leave: 0, notEntered: 0, totalSessions: 60 },
  { subject: 'Data Structures', code: 'AID21PCL202', present: 13, absent: 12, leave: 0, notEntered: 0, totalSessions: 60 },
  { subject: 'Probability and Statistics', code: 'AID21PCL203', present: 14, absent: 6, leave: 0, notEntered: 0, totalSessions: 60 }
];

async function openApp(page: Page) {
  await page.clock.setFixedTime(new Date('2026-09-24T10:20:00'));   // a Thursday with classes
  await page.addInitScript(() => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    localStorage.setItem('cos_timetable_choice', 'aids');
  });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
}

async function horizontalOverflow(page: Page) {
  return page.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll('body *')].filter((el) => {
      if (el.closest('#cd-assistant-panel')) return false;            // off-canvas panel, slides in
      const r = el.getBoundingClientRect();
      if (!r.width || r.right <= vw + 0.5 || getComputedStyle(el).position === 'fixed') return false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (/auto|scroll|hidden|clip/.test(getComputedStyle(p).overflowX)) return false;   // inside a scroller
      }
      return true;
    }).slice(0, 5).map((el) => `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).split(' ')[0]} → ${Math.round(el.getBoundingClientRect().right)}px`);
    return { scrollWidth: document.documentElement.scrollWidth, clientWidth: vw, wide };
  });
}

async function inViewport(page: Page, selector: string) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return `missing: ${sel}`;
    const r = el.getBoundingClientRect();
    const ok = r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.width > 0;
    return ok ? true : `${sel} at ${Math.round(r.left)},${Math.round(r.top)}–${Math.round(r.right)},${Math.round(r.bottom)} in ${innerWidth}x${innerHeight}`;
  }, selector);
}

for (const width of WIDTHS) {
  test.describe(`${width}px phone`, () => {
    test.use({ viewport: { width, height: 640 } });

    test('no page is wider than the screen', async ({ page }) => {
      await openApp(page);
      for (const p of PAGES) {
        await page.evaluate((name) => (window as any).navigate(name), p);
        await page.waitForTimeout(250);
        const o = await horizontalOverflow(page);
        expect(o.scrollWidth, `${p}: page is ${o.scrollWidth}px on a ${o.clientWidth}px screen (${o.wide.join(', ')})`).toBeLessThanOrEqual(o.clientWidth);
        expect(o.wide, `${p}: elements past the right edge`).toEqual([]);
      }
    });

    test('attendance pop-ups keep their Save button on screen', async ({ page }) => {
      await openApp(page);
      await page.evaluate((rows) => (window as any).showAttendanceScanReviewModal(rows), SCAN_ROWS);
      expect(await inViewport(page, '#ab-review-modal-backdrop .review-footer .btn-primary')).toBe(true);
      await page.evaluate(() => (window as any).saveAllReviewedBaselines());
      await page.evaluate(() => document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove()));

      await page.evaluate(() => (window as any).showBaselineModal());
      expect(await inViewport(page, '#baseline-modal-backdrop .baseline-actions .btn-primary')).toBe(true);
      // still reachable after scrolling the form to its end
      await page.evaluate(() => { const m = document.querySelector('#baseline-modal-backdrop .modal') as HTMLElement; m.scrollTop = m.scrollHeight; });
      expect(await inViewport(page, '#baseline-modal-backdrop .baseline-actions .btn-primary')).toBe(true);
      expect(await inViewport(page, '#ab-present')).toBe(true);   // form scrolled, not clipped
    });

    test('the × that closes a sheet is a 44 px tap and its icon stays inside the sheet', async ({ page }) => {
      await openApp(page);
      const sheets = [
        { id: 'tt-preview-backdrop', open: () => (window as any).showTimetablePreviewModal([{ day: 'Mon', time: '09:00', end: '10:00', subject: 'Physics', type: 'lecture' }]) },
        { id: 'whatsapp-import-backdrop', open: () => (window as any).showWhatsAppImport() },
      ];
      for (const s of sheets) {
        await page.evaluate(s.open);
        const x = page.locator('.modal-backdrop .modal-close, .modal-backdrop .c2-x').first();
        await expect(x, `${s.id}: close button`).toBeVisible();
        const box = await x.evaluate((b) => {
          const r = b.getBoundingClientRect(), i = (b.querySelector('svg') || b).getBoundingClientRect();
          const head = (b.closest('.modal') as HTMLElement).getBoundingClientRect();
          const px = (n: number) => Math.round(n * 100) / 100;   // 43.99999 while the sheet slides in is 44
          return { w: px(r.width), h: px(r.height), iconRight: i.right, iconTop: i.top, modalRight: head.right, modalTop: head.top, vw: innerWidth };
        });
        expect(box.w, `${s.id}: tap width`).toBeGreaterThanOrEqual(44);
        expect(box.h, `${s.id}: tap height`).toBeGreaterThanOrEqual(44);
        expect(box.iconRight, `${s.id}: icon inside the sheet`).toBeLessThanOrEqual(box.modalRight);
        expect(box.iconTop, `${s.id}: icon inside the sheet`).toBeGreaterThanOrEqual(box.modalTop);
        await page.evaluate(() => document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove()));
      }
    });

    test('every sheet a student can open keeps its whole 44 px × inside the sheet', async ({ page }) => {
      await openApp(page);
      const openers = ['showAddTaskModal', 'showBaselineModal', 'showHolidayModal', 'showNoticeChannelModal', 'showReminderSheet',
        'showTimetableEntryModal', 'showDevNotesModal', 'showDeclutterDeskModal'];   // email sign-in and stale subjects need sign-in or data: not covered here
      const measured: string[] = [], small: string[] = [];
      for (const name of openers) {
        await page.evaluate((n) => { document.querySelectorAll('.modal-backdrop').forEach((b) => b.remove()); try { (window as any)[n]?.(); } catch { /* needs data: skipped */ } }, name);
        const x = page.locator('.modal-backdrop .modal-close').first();
        if (!(await x.waitFor({ timeout: 1500 }).then(() => true, () => false))) continue;   // some sheets load their file first
        const seen = await x.evaluate((b) => {
          const r = b.getBoundingClientRect(), v = ((b.closest('.modal, .vault-view') || document.documentElement) as HTMLElement).getBoundingClientRect();
          return Math.min(Math.min(r.right, v.right, innerWidth) - Math.max(r.left, v.left, 0), Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top));
        });
        measured.push(name);
        if (seen < 43.5) small.push(`${name}: ${Math.round(seen)} px`);
      }
      expect(small, 'sheets whose × has less than 44 px to tap').toEqual([]);
      expect(measured, 'every listed sheet opened and was measured').toEqual(openers);
    });

    test('the full-screen Vault viewer keeps its whole 44 px × inside the screen', async ({ page }) => {
      await openApp(page);
      // The viewer's opener is private to app.js, so this is its header markup (vaultViewInApp) on the real stylesheet.
      await page.evaluate(() => {
        const b = document.createElement('div');
        b.className = 'modal-backdrop vault-full';
        b.innerHTML = `<div class="modal vault-view" role="dialog"><div class="modal-header" style="gap:8px">
          <span class="modal-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">note.pdf</span>
          <button type="button" class="btn-secondary" style="font-size:var(--text-base);white-space:nowrap">Full screen</button>
          <button type="button" class="btn-secondary" style="font-size:var(--text-base);white-space:nowrap">Download</button>
          <button class="modal-close" aria-label="Close" id="vault-view-close"><svg width="16" height="16" viewBox="0 0 16 16"></svg></button></div></div>`;
        document.body.appendChild(b);
      });
      const x = page.locator('#vault-view-close');
      await expect(x).toBeVisible();
      const seen = await x.evaluate((b) => {
        const r = b.getBoundingClientRect(), v = (b.closest('.vault-view') as HTMLElement).getBoundingClientRect();
        return { w: Math.min(r.right, v.right) - Math.max(r.left, v.left), h: Math.min(r.bottom, v.bottom) - Math.max(r.top, v.top) };
      });
      expect(seen.w, 'tappable width').toBeGreaterThanOrEqual(44);
      expect(seen.h, 'tappable height').toBeGreaterThanOrEqual(44);
    });

    test('timetable Present / Absent buttons are full-size and the class name is readable', async ({ page }) => {
      await openApp(page);
      await page.evaluate(() => (window as any).navigate('timetable'));
      const card = page.locator('.tt-blk:has(.tt-att)').first();
      await expect(card).toBeVisible();
      const present = card.locator('.tt-mk').first();
      await expect(present).toHaveAccessibleName(/^Present, mark /);
      const box = (await present.boundingBox())!;
      expect(box.height, 'Present button height').toBeGreaterThanOrEqual(44);
      expect(box.width, 'Present button width').toBeGreaterThanOrEqual(44);
      // Names swap to the short one when the full one does not fit, so none is ever cut.
      const cut = await page.locator('#page-timetable .tt-nm b').evaluateAll((els) => els.filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent));
      expect(cut, 'cut class names').toEqual([]);
    });

    // v168: the 145px time column pushed Today's Missed button off the
    // screen, where the page's overflow clip hid it from the check above.
    // Register: live and ended classes are both marked on the day rail.
    test("Today's day keeps its rows and the now card's Present button fully on screen", async ({ page }) => {
      await openApp(page);
      const slots = page.locator('#page-dashboard .c2-row');
      expect(await slots.count(), 'class rows on Today').toBeGreaterThan(0);
      const markButtons = '#page-dashboard .c2-face, #page-dashboard .c2-now button, #page-dashboard .c2-all';
      const offscreen = await page.evaluate((sel) => [...document.querySelectorAll(sel)]
        .map((b) => b.getBoundingClientRect()).filter((r) => r.left < 0 || r.right > innerWidth + 0.5)
        .map((r) => `${Math.round(r.left)}–${Math.round(r.right)}`), markButtons);
      expect(offscreen, `buttons past the ${width}px screen edge`).toEqual([]);
    });
  });
}

// v168: Today opened at the previous page's scroll offset (greeting and stat
// tiles already scrolled away on a phone), and every in-place re-render
// replayed the greeting's settle-in animation, so the top of the page looked
// like it kept reloading.
test.describe('Today on a phone', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('opens at the top, and a Present tap does not replay the greeting animation', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => (window as any).navigate('settings'));
    // 'instant': the page glides by default, and Safari's engine has not moved yet when asked straight after.
    await page.evaluate(() => window.scrollTo({ top: 1500, behavior: 'instant' }));
    expect(await page.evaluate(() => window.scrollY), 'settings scrolled').toBeGreaterThan(0);
    await page.evaluate(() => (window as any).navigate('dashboard'));
    expect(await page.evaluate(() => window.scrollY), 'Today scroll offset').toBe(0);
    expect(await inViewport(page, '#page-dashboard .desk-greeting')).toBe(true);

    const masthead = page.locator('#page-dashboard .desk-masthead');
    await expect(masthead, 'arriving on Today plays the settle-in').not.toHaveClass(/is-settled/);
    const target = page.locator('#page-dashboard .c2-now [data-c2-mark="attended"], #page-dashboard .c2-row.needs-mark .c2-face').first();
    const isCard = await target.evaluate((e) => e.hasAttribute('data-c2-mark'));
    await target.click();
    if (!isCard) await page.locator('.c2-sheet').getByRole('button', { name: /^Present/ }).click();
    await expect(masthead, 'in-place re-render keeps the greeting still').toHaveClass(/is-settled/);
    await page.evaluate(() => (window as any).navigate('timetable'));
    await page.evaluate(() => (window as any).navigate('dashboard'));
    await expect(masthead, 'coming back plays it again').not.toHaveClass(/is-settled/);
  });
});

// v169: the countdown to the next class's start, or the current class's end.
// Since the Register day rail it lives on the Next / In class row. These run
// in a real browser with a controllable clock.
const COUNTDOWN_TT = {
  0: [], 1: [], 2: [
    { subject: 'Data Structures Lab', code: 'DSL', time: '10:00', end: '12:00', room: 'FF-28', teacher: 'Prof. VJM', type: 'lab' },
    { subject: 'Open Elective 2', code: 'OE2', time: '12:45', end: '14:45', room: 'SF-31', teacher: 'Faculty', type: 'lecture' }
  ], 3: [], 4: [], 5: [], 6: []
};

async function openAppAt(page: Page, iso: string) {                 // 2026-09-29 is a Tuesday
  await page.clock.install({ time: new Date(iso) });
  await page.addInitScript((tt) => {
    localStorage.setItem('cos_onboarding_dismissed', 'true');
    localStorage.setItem('cos_onboarding_done', '1');
    localStorage.setItem('cos_custom_timetable', JSON.stringify(tt));
  }, COUNTDOWN_TT);
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => typeof (window as any).navigate === 'function');
  await page.evaluate(() => (window as any).navigate('dashboard'));
}

for (const width of WIDTHS) {
  test.describe(`${width}px phone: class countdown`, () => {
    test.use({ viewport: { width, height: 640 } });

    for (const [label, iso, count, row, words] of [
      ['Next', '2026-09-29T08:40:00', '1h 20m', '.c2-next', 'Next, in 1h 20m'],
      ['In class', '2026-09-29T10:25:00', '1h 35m', '.c2-now', 'In class, 1h 35m left']
    ]) {
      test(`${label} row shows the countdown in words and stays inside the screen`, async ({ page }) => {
        await openAppAt(page, iso);
        const r = page.locator(`#page-dashboard ${row}`);
        await expect(r.locator('[data-beacon-count]')).toHaveText(count);
        await expect(r).toContainText(words);
        const bad = await page.evaluate((sel) => {
          const c = document.querySelector(`#page-dashboard ${sel}`) as HTMLElement;
          return [...c.querySelectorAll('button, .c2-st, .c2-nm, time')]
            .map((e) => ({ n: e.className || e.tagName, r: e.getBoundingClientRect() }))
            .filter(({ r }) => r.left < 0 || r.right > innerWidth + 0.5)
            .map(({ n, r }) => `${n} ${Math.round(r.left)}–${Math.round(r.right)}`);
        }, row);
        expect(bad, `row contents outside the screen at ${width}px`).toEqual([]);
        // Read inside the page in one step: Today can redraw between finding a button and measuring it.
        const heights = await page.evaluate((sel) => [...document.querySelectorAll(`#page-dashboard ${sel} .c2-acts button`)]
          .filter((e) => e.checkVisibility()).map((e) => e.getBoundingClientRect().height), row);
        expect(heights.length, 'the row has buttons to measure').toBeGreaterThan(0);
        for (const h of heights) expect(h, 'Present / More height').toBeGreaterThanOrEqual(43.99);   // 44, less the browser's rounding
      });
    }
  });
}

test.describe('class countdown ticks', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('counts down in place, then switches the Next row to In class at the start minute', async ({ page }) => {
    await openAppAt(page, '2026-09-29T09:58:00');
    await page.clock.pauseAt(new Date('2026-09-29T09:58:30'));
    const count = page.locator('#page-dashboard [data-beacon-count]');
    const masthead = page.locator('#page-dashboard .desk-masthead');
    await expect(count).toHaveText('2 min');
    await expect(page.locator('#page-dashboard .c2-day')).toHaveAttribute('data-beacon', 'next');
    await page.evaluate(() => { (document.querySelector('#page-dashboard .desk-masthead') as any).__probe = true; });

    await page.clock.runFor(31_000);                                   // 09:59:01 -> one minute tick has run
    await expect(count).toHaveText('1 min');
    expect(await page.evaluate(() => !!(document.querySelector('#page-dashboard .desk-masthead') as any).__probe),
      'a minute tick must edit the number in place, not rebuild Today').toBe(true);

    await page.clock.runFor(60_000);                                   // 10:00:01 -> class has started
    const rail = page.locator('#page-dashboard .c2-day');
    await expect(rail).toHaveAttribute('data-beacon', 'live');
    await expect(count).toHaveText('2h 00m');
    await expect(rail.locator('.c2-now')).toContainText('In class');
    await expect(rail.locator('.c2-row')).toContainText('Open Elective 2');
    expect(await page.evaluate(() => !!(document.querySelector('#page-dashboard .desk-masthead') as any).__probe),
      'Today is rebuilt once when the class starts').toBe(false);
    await expect(masthead, 'the rebuild must not replay the greeting animation').toHaveClass(/is-settled/);
    await expect(page.locator('#topbar-clock-text'), 'topbar clock flips with the countdown').toContainText('10:00 AM');
  });
});

test.describe('Subject Hubs: Select to remove', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('picked cards stay picked when the page is rebuilt in the background', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => (window as any).navigate('subjects'));
    await page.waitForTimeout(80);                                     // renderPage skips repeats within 50ms
    await page.evaluate(() => (window as any).toggleSubjectManageMode());
    const cards = page.locator('#page-subjects .attendance-subject-card');
    expect(await cards.count(), 'the sample timetable gives several subject cards').toBeGreaterThan(2);
    await cards.nth(0).click();
    await cards.nth(2).locator('.subject-select-checkbox').click();
    await expect(page.locator('.subject-bulk-count')).toHaveText('2 selected');

    // Cloud sync, a class starting or the day changing rebuild the page like this.
    await page.evaluate(() => { (document.querySelector('#page-subjects .attendance-subject-card') as any).__probe = true; });
    await page.waitForTimeout(80);
    await page.evaluate(() => (window as any).navigate('subjects'));
    expect(await page.evaluate(() => !!(document.querySelector('#page-subjects .attendance-subject-card') as any).__probe),
      'the cards were rebuilt').toBe(false);

    await expect(page.locator('.subject-bulk-count')).toHaveText('2 selected');
    await expect(page.locator('.subject-select-checkbox:checked')).toHaveCount(2);
    await expect(cards.nth(0).locator('.subject-select-checkbox')).toBeChecked();
    await expect(cards.nth(2).locator('.subject-select-checkbox')).toBeChecked();
    await expect(page.locator('.subject-bulk-delete-btn')).toBeEnabled();

    // Unticking still works after the rebuild, and Cancel starts fresh next time.
    await cards.nth(0).click();
    await expect(page.locator('.subject-bulk-count')).toHaveText('1 selected');
    await page.evaluate(() => (window as any).toggleSubjectManageMode());
    await page.waitForTimeout(80);
    await page.evaluate(() => (window as any).toggleSubjectManageMode());
    await expect(page.locator('.subject-bulk-count')).toHaveText('0 selected');
    await expect(page.locator('.subject-select-checkbox:checked')).toHaveCount(0);
  });
});

test.describe('Subject hub: one home per subject', () => {
  test.use({ viewport: { width: 360, height: 640 } });

  test('the hub fits the phone and its shelf action is reachable', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => (window as any).navigate('subjects'));
    await page.waitForTimeout(80);
    await page.locator('#page-subjects .attendance-subject-card').first().click();
    await expect(page.locator('.hub-head')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Present +1' })).toBeVisible();
    const section = page.locator('#hub-study-links');
    const add = section.getByRole('button', { name: '+ Link or file' });
    await add.scrollIntoViewIfNeeded();
    await expect(add).toBeInViewport({ ratio: 1 });
    const box = await add.boundingBox();
    expect(box!.height, 'shelf action is a real tap target').toBeGreaterThanOrEqual(40);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), 'no sideways scroll').toBeLessThanOrEqual(360);
  });
});

// #573: the open tab shows its label, and "Timetable" is the longest. Every tab
// has to stay inside the bar on common phone widths, whichever tab is open.
for (const width of [320, 360, 375, 412]) {
  test(`${width}px phone: every bottom tab stays inside the bar, whichever tab is open`, async ({ page }) => {
    await page.setViewportSize({ width, height: 760 });
    await openApp(page);
    for (const p of ['dashboard', 'timetable', 'subjects', 'assignments']) {
      await page.evaluate((n) => (window as any).navigate(n), p);
      await page.waitForTimeout(400);   // the label opens over 0.25 s
      const out = await page.evaluate(() => {
        const bar = document.querySelector('.bottom-nav')!.getBoundingClientRect();
        return [...document.querySelectorAll('.bottom-nav-item')].map((el) => el.getBoundingClientRect())
          .filter((r) => r.left < bar.left - 0.5 || r.right > bar.right + 0.5)
          .map((r) => `${Math.round(r.left)}-${Math.round(r.right)} outside ${Math.round(bar.left)}-${Math.round(bar.right)}`);
      });
      expect(out, `${p} open`).toEqual([]);
    }
    // Wider text than any real font here (Linux draws a few px wider than a Mac):
    // the open label shortens instead of pushing a tab out.
    await page.evaluate(() => { (document.querySelector('.bottom-nav') as HTMLElement).style.letterSpacing = '1.5px'; (window as any).navigate('timetable'); });
    await page.waitForTimeout(400);
    const wide = await page.evaluate(() => {
      const bar = document.querySelector('.bottom-nav')!.getBoundingClientRect();
      return [...document.querySelectorAll('.bottom-nav-item')].map((el) => el.getBoundingClientRect())
        .filter((r) => r.left < bar.left - 0.5 || r.right > bar.right + 0.5).length;
    });
    expect(wide, 'wider text: tabs outside the bar').toBe(0);
  });
}

test.describe('Tasks: empty page quick add', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  // The date goes into Due Date, so the title keeps only "Lab record" (tkQuickAdd).
  test('typing a task opens the Add Task form with its title and date filled in', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => (window as any).navigate('assignments'));
    const box = page.getByRole('textbox', { name: 'Type a task and press Enter' });
    await expect(box).toBeVisible();
    await expect(page.locator('#page-assignments [data-testid="wa-import-button"]')).toHaveCount(0);
    await box.fill('Lab record by 30 Sep');
    await box.press('Enter');
    await expect(page.locator('#task-title')).toHaveValue('Lab record');
    expect(await page.evaluate(() => [...document.querySelectorAll('input[type=date]')].map(i => (i as HTMLInputElement).value))).toContain('2026-09-30');
    expect((await horizontalOverflow(page)).wide).toEqual([]);
  });
});

test.describe('Settings: sections that save as you go', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a field saves on its own, and each clearing button is last in its own section', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => (window as any).navigate('settings'));
    await expect(page.getByRole('button', { name: /Save Changes/ })).toHaveCount(0);
    await page.locator('.st-me-edit').click();
    const roll = page.locator('#s-roll');
    await roll.fill('2026/AI/042');
    await roll.blur();
    await expect(page.locator('#st-profile .st-saved')).toHaveText('✓ Saved');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_profile') || '{}').rollNo)).toBe('2026/AI/042');
    // Typed, then the app is closed before the pause ends: still saved.
    await page.locator('#s-batch').pressSequentially('A2');
    await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_profile') || '{}').batch)).toBe('A2');
    await page.evaluate(() => (window as any).openSettingsSection('reminders'));
    await page.locator('#np-class-reminders').selectOption('30_min');
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem('cos_notif_prefs') || '{}').classReminders)).toBe('30_min');

    for (const [section, name] of [['data', /Clear my tasks/], ['subjects', /Clear timetable/]] as const) {
      await page.evaluate((k) => (window as any).openSettingsSection(k), section);
      await expect(page.locator(`#st-${section} button`).last()).toHaveText(name);
      await expect(page.locator(`#st-${section}`).getByRole('button', { name: /^Clear/ })).toHaveCount(1);
    }
    expect((await horizontalOverflow(page)).wide).toEqual([]);
  });
});

test.describe('Undo on quick taps', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('a hub Present +1 and a task tick can each be taken back from the toast', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => (window as any).navigate('subjects'));
    await page.locator('#page-subjects .attendance-subject-card').first().click();
    const live = () => page.evaluate(() => JSON.stringify(JSON.parse(localStorage.getItem('cos_attendance_live') || '{}')));
    const before = await live();
    await page.getByRole('button', { name: 'Present +1' }).click();
    expect(await live()).not.toBe(before);
    await undo(page);
    expect(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('cos_attendance_live') || '{}')).every((r: any) => !r.present))).toBe(true);

    await page.evaluate(() => {
      const ws = (window as any);
      ws.state.customTasks.push({ id: 't-undo', title: 'Lab record', status: 'pending', isCustom: true, dueDate: '2026-09-30' });
      ws.state.customTasks.push({ id: 't-other', title: 'Essay', status: 'pending', isCustom: true, dueDate: '2026-10-02' });
      ws.toggleAssignment('t-undo');
    });
    expect(await page.evaluate(() => (window as any).state.customTasks.find((t: any) => t.id === 't-undo').status)).toBe('submitted');
    await undo(page);
    expect(await page.evaluate(() => (window as any).state.customTasks.find((t: any) => t.id === 't-undo').status)).toBe('pending');
  });
});
