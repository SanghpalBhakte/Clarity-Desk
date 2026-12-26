# Settings home: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Settings opens as one card and seven rows; each row opens its own section, and every current setting keeps working.

**Architecture:** `renderSettings()` stays in `app.js` and keeps every field on the page. It draws a home (`.st-home`) and eight `.st-sec` sections, with only the open one shown. CSS makes that section a sheet on phones, a side panel on tablets and a right-hand column on laptops.

**Tech Stack:** Vanilla JS, CSS, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-26-settings-home-design.md`

## Global Constraints

- No `cos_*` key is added, renamed or removed, and no stored shape changes. Every field id in the spec's "Where every setting goes" table stays.
- All fields stay in `#page-settings` even when their section is closed.
- `navigate()`, hash routing and the tab bar's behaviour are not changed.
- Sizes: title 34, section title 20, rows 16, small text 14, never under 12. Rows at least 58 px, tap areas at least 44 px, row text at most 2 lines. Lexend only.
- Colours from the `--c2-*` tokens. The accent marks "now" only, so it is used in the Theme pictures and nowhere else here. Status colours are fixed.
- No boxes around sections: hairlines and space. The dark card is the only card.
- Words: "Theme", "Light / Dark / Auto", `THIS_PHONE` for "this phone / this computer". No course codes, no emoji, 12-hour times.
- `app.js` ceiling 25952 (25952 used, so no task may end above it); `style.css` 9700 (9650 used). More than 150 lines under a ceiling also fails: lower it with a written reason.
- Speed (owner's rule, 2026-12-26): no new file or request at start-up; `app.js` plus `style.css` do not grow in bytes; the median time of `renderSettings()` with the messy desk is not slower than before the change, measured the same way on the same machine. Report both numbers in the PR.
- Reduced motion: sections appear without sliding.
- Commit subjects are plain student words. One `claude/settings-home` PR. Ship only when the owner says so.

## Review Focus

1. A student changes one reminder: their name, exam date and attendance line must still be there. Test in Task 1.
2. A cloud sync redraws Settings while a student is typing in an open section: the section stays open, with their text and scroll position. Test in Task 2.
3. A student types a name and taps Done, or changes tab, at once: the name is saved. Test in Task 2.
4. A brand-new student with no name, subjects, exam or timetable: no "undefined", "0 of 0" or empty row text. Tests in Tasks 2 and 3.
5. Notifications blocked: the home says "Blocked", never "Balanced", so nobody waits for reminders that can't arrive. Test in Task 3.

---

### Task 1: A missing field never wipes a saved setting

**Files:**
- Modify: `app.js` `saveSettings()` (from line 24135)
- Create: `tests/settings-home.spec.ts`
- Modify: `package.json` (add the new spec to `test:screens`)

**Interfaces:**
- Produces: `saveSettings(opts)` with the same signature. For any field that is not on the page, it writes back the saved value.

- [ ] **Step 1: Write the failing test** `a field that is not on the page keeps its saved value`. Seed a full `cos_profile` (with `examDate: '2027-01-02'`, `examLabel: 'End-Sem'`), `cos_att_target` 80 and `cos_notif_prefs` with `classReminders: '1_hour'`, `dailySummaryTime: '07:15'`. Open Settings, then:

```ts
await page.evaluate(() => {
  document.querySelectorAll('#s-name, #s-exam-date, #s-exam-label, #s-att-target, #np-class-reminders, #np-summary-time').forEach((e) => e.remove());
  (window as any).saveSettings({ quiet: true });
});
expect(profile).toMatchObject({ name: 'Asha', examDate: '2027-01-02', examLabel: 'End-Sem' });
expect(attTarget).toBe(80);
expect(prefs).toMatchObject({ classReminders: '1_hour', dailySummaryTime: '07:15' });
```

Also `a field the student empties is saved empty`: clear `#s-college`, blur, expect `college` to be `''`.

- [ ] **Step 2: Run it.** `npx playwright test tests/settings-home.spec.ts --project=chromium-mobile`. Expected: the first test fails with `name` equal to `''`; the second passes.
- [ ] **Step 3: Implement.** In `saveSettings()`, fall back to `liveProfile`, `getAttendanceTarget()` and `loadNotifPrefs()` when the element is `null`. An element that exists but is empty still saves empty.
- [ ] **Step 4: Run it again** plus `tests/reminder-presets.spec.ts` and `tests/settings-briefing-calm.spec.ts`. Expected: all pass.
- [ ] **Step 5: Commit** `fix: Changing one setting can never clear another`.

### Task 2: The home, and sections that open one at a time

**Files:**
- Modify: `app.js` `renderSettings()` to `settingsJump()` (23279-23884), `openCollegePortal()` (9042), `openCountdownSettings` (16323), `renderPage()` (beside line 11834), the save-status function (near 3490)
- Modify: `style.css` (7605-7740: the jump list goes, home and section styles replace it)
- Test: `tests/settings-home.spec.ts`; update `tests/mobile-layout.spec.ts`, `tests/calmer-bug-fixes.spec.ts`, `tests/notices-retired.spec.ts`, `tests/reminder-presets.spec.ts`, `tests/settings-briefing-calm.spec.ts`, `tests/photo-choice.spec.ts`, `tests/dev-notes.spec.ts`

**Interfaces:**
- Consumes: `saveSettings(opts)` from Task 1.
- Produces:
  - `openSettingsSection(key: string, focusId?: string): void` and `closeSettingsSection(): void`, both on `window`.
  - `settingsJump(key)` stays and calls `openSettingsSection`, with old names mapped: `classes` to `attendance`, `about` to `help`, `danger` to `data`.
  - `settingsHomeValues(): { [key: string]: string }`, the current choice for each of the seven rows.
  - `syncSettingsHome(): void`, which refreshes the card and rows in place.
  - `settingsFlush(): void`, the current pending-typing save, moved out of `settingsWire`.
  - Markup: `.st-home`, `.st-me`, `button.st-item[data-st]` with `.st-val`, `section.st-sec#st-<key>` with `.is-open`, `.st-done`, `.st-scrim`, `body.st-open`.

- [ ] **Step 1: Write the failing tests** (393 x 852 unless stated):

```ts
// home
await expect(page.locator('.st-item')).toHaveCount(7);
await expect(page.locator('.st-sec:visible')).toHaveCount(0);
expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight)).toBe(true); // at 393x852, in-app size
// open and close
await page.locator('.st-item[data-st="attendance"]').click();
await expect(page.locator('#st-attendance')).toBeVisible();
await page.keyboard.press('Escape');
await expect(page.locator('.st-item[data-st="attendance"]')).toBeFocused();
// above the tab bar, under pop-ups
expect(await page.evaluate(() => document.elementFromPoint(196, innerHeight - 30)!.closest('.st-sec') !== null)).toBe(true);
```

Named tests to add:
  - `every setting has a home`: each id in the spec's table is inside the section the table names, exactly once.
  - `the page behind an open section can't be reached`: Tab 40 times; focus stays in the open section.
  - `a pop-up opened from a section is on top`: Exams, "Plan a holiday"; `elementFromPoint` at the pop-up's centre is inside `.modal-backdrop`.
  - `typed then Done at once is saved`: fill `#s-name`, click Done without waiting; `cos_profile.name` is the new name. Repeat with `navigate('dashboard')`.
  - `a redraw keeps the open section`: open You, type in `#s-college`, call `renderPage('settings')`; the section is still open with the text and the same `scrollTop`.
  - `leaving Settings closes the section`: `navigate('dashboard')` leaves no `st-open` on `body` and nothing inert.
  - `new student`: empty desk; the name reads "Add your name", and the home's text has no "undefined", "NaN" or "null".
  - `deep links`: `openCountdownSettings()` shows and focuses `#s-exam-label`; `openCollegePortal()` with no link shows `#nc-wa-url`.
  - `card states`: each row of the spec's card table, by seeding `cos_last_backup` and using the signed-in stub from `tests/toasts.spec.ts`.

- [ ] **Step 2: Run them.** Expected: all fail on the missing `.st-item`.
- [ ] **Step 3: Implement the markup.** Regroup the fields as in the spec's table, using small local helpers for a row and a field so the repeated inline styles go. `state.settingsOpen` (memory only) holds the open key; `renderSettings()` restores it and its `scrollTop`.
- [ ] **Step 4: Implement opening and closing.** Close calls `settingsFlush()` first. While a phone or tablet section is open, set `inert` on the home and on the shell around `#main-content` (not on `#toast-container`), and put focus back on the row that opened it.
- [ ] **Step 5: Implement the CSS.** The tab bar is `z-index: 100`, pop-ups 200, and `.app-shell` and `#main-content` are 1. So `body.st-open :is(.app-shell, #main-content) { z-index: 150; }`, with the section and its scrim fixed inside. Copy the class sheet's shape, timing and reduced-motion rule.
- [ ] **Step 6: Keep the home current.** Call `syncSettingsHome()` at the end of `saveSettings()`, `setAccent()`, the save-status function and `exportData()`.
- [ ] **Step 7: Update the older tests.** They open the right section first, then assert the same thing. The three jump-list tests in `calmer-bug-fixes.spec.ts` go, because the list is gone; `mobile-layout.spec.ts` line 201 needs another long page to scroll. No saved-data assertion is loosened.
- [ ] **Step 8: Run** the new spec and every spec listed above on `chromium-mobile` and `chromium-desktop`, then `npm run lint` and `npm test`. Expected: pass, `app.js` at or under 25952.
- [ ] **Step 9: Commit** `Settings opens as one short list, and each row opens its own page`.

### Task 3: Reminders and Attendance

**Files:**
- Modify: `app.js` (Reminders and Attendance sections, `NOTIF_PRESETS` notes only), `style.css`
- Test: `tests/settings-home.spec.ts`, `tests/reminder-presets.spec.ts`

**Interfaces:**
- Consumes: `syncSettingsHome()`, `settingsHomeValues()`.
- Produces: `stepAttendanceLine(by: number): void` on `window`; `attendanceLineNote(line: number): string`.

- [ ] **Step 1: Write the failing tests.**
  - `the line moves by one and saves`: at 75, tap + six times; `#s-att-target` and `cos_att_target` are 81 and the home says "Above 81%". It stops at 50 and 100, where that button is disabled.
  - `the note counts subjects`: with the messy desk, `attendanceLineNote(75)` equals the count of subjects whose `getSubjectAttendance(s).pct` is at or above their line. Exact copy: "3 of 6 subjects are above this now"; when any subject has its own line, "3 of 6 subjects are above their line now"; with no marks at all, "Mark a few classes to see where you stand".
  - `typing a line still works`: fill `#s-att-target` with 80, blur; saved as 80. Fill 20; saved as 75, as today, and the box shows 75.
  - `reminders on the home`: stub `Notification.permission`: `denied` gives "Blocked", `default` gives "Not on yet", `granted` gives the preset name, and "Custom" after changing one line.
  - `blocked reminders say what to do`: the section shows "Your browser is blocking reminders" and the "Check again" button.
- [ ] **Step 2: Run them.** Expected: fail on `stepAttendanceLine` and the home text.
- [ ] **Step 3: Implement.** The buttons change `#s-att-target` and send a `change` event, so the normal autosave runs. Subjects with no marks are left out of both numbers. The presets become one three-way switch that keeps `.np-preset`, `#np-preset-note`, `#np-custom` and Undo.
- [ ] **Step 4: Replace the technical words:** "Browser Notification Permission" becomes "Reminders on this phone", "Granted / Not Requested / Blocked" becomes "On / Not on yet / Blocked", "Test Notification" becomes "Send a test", "Local Desk Mode" becomes "Not signed in", "Export Desk Backup (.json)" becomes "Back up", "Restore Backup (.json)" becomes "Restore a backup".
- [ ] **Step 5: Run** both specs on both projects. Expected: pass.
- [ ] **Step 6: Commit** `Reminders and your attendance line are quicker to change`.

### Task 4: The Themes panel

**Files:**
- Modify: `app.js` (`PALETTE_SWATCHES` 11245, Look section), `style.css` (`.look-*`)
- Test: `tests/settings-home.spec.ts`

**Interfaces:**
- Consumes: `setAccent(accent, event)`, `setTheme(setting, event)`, `updateThemeSelector(setting)`, unchanged. Buttons keep `.theme-swatch`, `.palette-swatch`, `data-accent` and `aria-pressed`.
- Produces: `PALETTE_SWATCHES` entries gain `dark: [page, ink, now, accent]`, `weight` and `mark: 'dot' | 'sun' | 'tape'`.

- [ ] **Step 1: Write the failing tests.** `Theme pictures match the real Themes`: for each Theme in light and dark, the picture's page, ink, now and accent colours equal `--c2-bg`, `--c2-ink`, `--c2-now` and `--c2-acc` once that Theme is applied. `pictures follow Light and Dark`: tapping Dark changes all four. `each picture says DSA` and none says DEMP. Names: each button's accessible name is just the Theme name.
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement** two across, each with the Theme's name in its own title weight (700 / 600 / 650 / 500) and a small "In class · DSA" card with its own mark: marigold dot, olive dot, half sun, dotted tape. The sample card is `aria-hidden`. Light / Dark / Auto sits below, with "Auto follows your phone".
- [ ] **Step 4: Run** the new spec, `tests/new-user-defaults.spec.ts` and `tests/a11y.spec.ts`. Expected: pass.
- [ ] **Step 5: Commit** `Each Theme now shows how it really looks before you pick it`.

### Task 5: Laptops

**Files:**
- Modify: `app.js` (remove `paintTodayPreview`), `style.css` (Settings grid; drop `.today-preview` from the shared selectors)
- Test: `tests/laptop-layouts.spec.ts` (the #479 group, lines 204-268), `tests/settings-home.spec.ts`

**Interfaces:**
- Consumes: `openSettingsSection`, `paneWide()`.

- [ ] **Step 1: Replace the #479 tests** with: `1280 and 1920 px: the open section sits right of the list` (section `x` at or past the list's right edge, Reminders open first, its row has `aria-current="true"`, nothing inert, no scrim); `picking a row swaps the section and moves focus to its title`; `768 and 1024 px: a 420 px panel on the right`; `crossing 1280 px keeps the open section`; `opening Settings first shows no countdown card and saves nothing` (kept from the old group).
- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement**, then delete the picture of Today and its styles. `grep -n "today-preview" app.js style.css` returns nothing.
- [ ] **Step 4: Run** `tests/laptop-layouts.spec.ts`, `tests/today-c2.spec.ts` and `tests/c2-shell.spec.ts` on `chromium-desktop`: Today must look the same after the selector change. Expected: pass.
- [ ] **Step 5: Commit** `On a laptop, Settings shows the list and the open page side by side`.

### Task 6: Docs, full checks and the pull request

**Files:**
- Modify: `docs/ARCHITECTURE.md` (lines 40, 43, 84, 117, 119, 174), `tests/size-ceiling.json`

- [ ] **Step 1: Update the docs**, and lower either ceiling that ends more than 150 lines under, with a written reason.
- [ ] **Step 2: Look at it.** Before and after shots of the home and all eight sections, phone and laptop, light and dark, plus 320 px, a long name and college, and all four Themes. Compare with the approved picture and fix what differs.
- [ ] **Step 3: Run the three-task check** on a phone-size screen from the home: class reminders off, line to 80%, backup made. Count the taps and report them.
- [ ] **Step 4: Run** `npm run lint`, `npm test`, `npm run test:visual` and `npm run test:changed`. Expected: pass. Report any skip.
- [ ] **Step 5: Open a draft PR** with the shots, then `gh workflow run visual-snapshots.yml --ref claude/settings-home`. After review, mark it ready and merge with `npm run merge-pr -- <n>` once Tests is green. Do not ship.
- [ ] **Step 6: Owner's phone check (iQOO 11)** after the next ship: open each row, change a reminder, back up, and use the phone's back button.
