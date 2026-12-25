# The tab answers: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Short messages (marks, finished tasks, new version, sync, offline) appear inside the open tab of the nav bar, with one action, instead of in a box.

**Architecture:** The toast code in `app.js` stays the only owner of the queue, keys, announcements and Undo. A toast may carry a `tab` field; when it is shown, `presentToast` first offers it to `tab-answer.js`, which draws one extra element over the open tab. If that file is missing, broken, or says no, the toast's box appears as today.

**Tech Stack:** Vanilla JS, Web Animations, Playwright. No new dependencies.

**Spec:** `docs/superpowers/specs/2026-12-25-tab-answers-design.md`

## Global Constraints

- The five `.bottom-nav-item` buttons, their `onclick`, and `navigate()` are not changed, wrapped or moved.
- While talking the element has `pointer-events: none`. It takes taps only while holding an action.
- An action ignores taps for 350 ms after it appears and 450 ms after a tab change.
- With no message, the bar's positions and sizes equal today's exactly.
- Follow the open tab by observing `aria-current`, never `class`. Measure other tabs from computed min-width, padding, gap and a 20 px icon, never `offsetWidth`.
- Colours: `--c2-on-bg` / `--c2-on-ink`; win `--c2-ok`, with white text in light and `#111214` in dark. Text contrast at least 4.5:1. Lexend only.
- Motion: `--ease-calm`; other tabs settle in 200 ms, the pill in 380 ms. Never `transition: all`. Reduced motion: instant, no roll, no spread.
- No course codes, no emoji, no red for Absent. Percentages use one decimal.
- No `cos_*` key is added, renamed or removed. Old `card_countdown_*` markers are left alone.
- `app.js` ceiling 26332 (26330 used), `style.css` 9700 (9698 used). All new CSS lives in `tab-answer.js`, as `start-link.js` does. More than 150 lines under a ceiling also fails.
- Commit subjects are plain student words. Each PR is a `claude/*` branch. Ship only when the owner says so.

## Review Focus

1. A student marks five classes quickly: each new mark replaces the last answer at once, and Undo always belongs to the newest one. Test in Task 2.
2. A mark while "Retry" is held: the mark is answered at once and Retry becomes the dot on More. Test in Task 4.
3. A sheet opens or typing starts while Undo is held: Undo moves to the box with its remaining time. Test in Task 1.
4. A subject with no figures yet, or during a holiday: the tab says "Present", never "NaN%" or "0.0%". Test in Task 2.
5. Switch tapped with no network: the app still reloads and opens offline. Test in Task 4.

## Files

- Create `tab-answer.js`: the drawing, its styles, its phase clock, the finger spread.
- Create `tests/verify_tab_answer.mjs` (timeline maths), `tests/tab-answers.spec.ts` (real bar).
- Modify `app.js`: small hooks in the toast code, and a `tab` field on the chosen messages.
- Modify `sw.js`, `scripts/ship.mjs`, `tests/verify_hosting_files.mjs`, `package.json`, `docs/ARCHITECTURE.md`, `docs/POLISH.md`.

The working trial is in the session scratchpad: `/private/tmp/claude-501/s/600953527540/scratchpad/board/real/probe.js` and `nav.real.mjs`. Task 1 copies `nav.real.mjs` into the repo first, because the scratchpad can be cleared.

---

# PR 1: attendance and tasks (branch `claude/bar-answers`)

### Task 1: The element, on the real bar

**Files:** Create `tab-answer.js`, `tests/verify_tab_answer.mjs`, `tests/tab-answers.spec.ts`. Modify `app.js` (toast code 2380–2900, `init`), `sw.js:32`, `scripts/ship.mjs:52`, `tests/verify_hosting_files.mjs:20,120`, `package.json`, `tests/size-ceiling.json`.

**Interfaces, produced:**

```js
// The `tab` field of showToast / showUndoToast options
// { say: string, short?: string, from?: number, to?: number, win?: string, sayUntil?: number, hold?: number }
// sayUntil default 4000 (ms after the start); hold default 8000. from/to roll the number at the end of `say`.

// tab-answer.js
export function timeline(tab, hasAction) // -> { steps: [{ phase: 'say'|'win'|'do', at, until }], total }
export function createTabAnswer({ toBox, close, run, pause, resume, missed, haptic })
//   toBox(t): show this toast in the box; close(t); run(t): press its action;
//   pause(t, why) / resume(t, why): keyboard focus; missed(t): held time ran out unanswered
// -> { show(t): boolean, hide(t), sync(t), spread(render), dot(name, on), showing(): toast|null }
```

`show` returns false when: no visible bar or side menu label, a `.modal-backdrop`, `#onboarding-backdrop`, `html.more-sheet-open` or `body.c2-sheeted` is present, a text field is focused on a touch screen, or neither `say` nor `short` fits at 14 px. `sync` re-reads `t.pauses`. The element is `button.cd-say`.

- [ ] **Step 1: Write `tests/verify_tab_answer.mjs`**

```js
timeline({ say: 'DEMP 69.7%' }, true)
// steps: say 600–4000, do 4000–12000; total 12000
timeline({ say: 'Overall 75.1%', win: 'Back above 75%' }, true)
// say 600–2400, win 2400–5800, do 5800–13800; total 13800
timeline({ say: 'Offline' }, false)          // say 600–4000; total 4000
timeline({ say: 'Done', sayUntil: 3000 }, true)   // do 3000–11000; total 11000
timeline({ say: 'Not synced', hold: 60000 }, true) // do 4000–64000; total 64000
```

- [ ] **Step 2: Run** `node tests/verify_tab_answer.mjs`. Expected: fails, `tab-answer.js` not found.
- [ ] **Step 3: Write `tests/tab-answers.spec.ts`** by porting every check in the trial's `nav.real.mjs` except "machine speed" and "without messages". Drive it with `showToast(msg, 'done', { tab, action })`, load the desk with `MESSY_DESK`, and wait for `window.tabAnswer`. Add:

```ts
test('with the file blocked, tabs work and the box appears')   // route **/tab-answer.js -> abort; .toast-show has text; 4 tabs open
test('offline: the file comes from the saved copy')            // service workers allowed; go offline; reload; window.tabAnswer exists
test('a sheet opening moves Undo to the box with its time left') // open at 6000 ms: .toast-show Undo visible, gone by 12000 ms
test('typing moves it to the box')                             // same, focusing the quick-add field on a touch screen
test('keyboard focus on Undo pauses it')                       // focus, run 20000 ms, still there; blur, closes after its remaining time
test('announced once')                                         // #cd-announce gets the full message exactly once across all phases
```

- [ ] **Step 4: Run** `npx playwright test tests/tab-answers.spec.ts --project=chromium-mobile`. Expected: fails, no `window.tabAnswer`.
- [ ] **Step 5: Write `tab-answer.js`** from the trial's `probe.js`: keep `fit`, `place`, the side menu branch, the guards and the focus return; replace its own `cdSay` timers with one clock per toast that reads `timeline`, stops while `t.pauses.size`, and keeps `t.tabElapsed` so a toast that steps aside resumes in the same phase. Calls `toBox(t)` when a sheet, typing or a resize makes the place unusable. The mutation observers disconnect when nothing is showing. `spread` and `dot` are stubs here (`spread(render)` calls `render()`).
- [ ] **Step 6: Hook the toast code in `app.js`.**
  - After the first Today render: `import('./tab-answer.js').then(m => { window.tabAnswer = m.createTabAnswer({…}); }).catch(() => {})`.
  - `presentToast`: `t.inTab = !!(t.tab && window.tabAnswer?.show(t))`; append `t.el` to the container only when false.
  - `toastRestart`: when `t.inTab`, the duration is `timeline(...).total` (exposed as `t.tabTotal` by `show`).
  - `fillToastEl` re-shows; `toastPause` and `toastRun` call `sync`; `closeToast`, `closeToastQuietly` and `toastMakeRoomForFailure` call `hide`.
  - `showToast` copies `opts.tab` into `fields`.
  - Every call is wrapped so that a throw falls back to the box and sets `window.tabAnswer = null`.
- [ ] **Step 7: Add the file** to `PRECACHE_ASSETS` in `sw.js` (same pinned commit as its neighbours), `CDN_FILES` in `scripts/ship.mjs`, and both lists in `tests/verify_hosting_files.mjs`. Add the spec to `test:screens` and `test:mobile`. If the file is not yet on jsDelivr at that commit, precaching it fails quietly by design (it is not a core asset); ship re-pins the commit.
- [ ] **Step 8: Raise the `app.js` ceiling** by the lines used, `why`: "Messages answer in the open tab: hooks inside the toast code; Task 5 removes the milestone card and lowers this again".
- [ ] **Step 9: Run** `npm run lint`, `npm test`, `npm run test:pwa-smoke`, and the new spec on `chromium-mobile` and `chromium-desktop`. Expected: all pass, and `tests/toasts.spec.ts` passes unchanged, because no message uses `tab` yet.
- [ ] **Step 10: Commit** `chore: the open tab can show a short message`

### Task 2: Marks and tasks use it

**Files:** Modify `app.js` (`setAttendance` 15433, `markEndedPresent` 15538, `logSubjectAttendanceAction` 18346, `celebrateTaskDone` 25572, untick 25610). Test `tests/tab-answers.spec.ts`, `tests/verify_attendance_undo.mjs`, and the specs that click a mark or task Undo.

**Interfaces, produced:** `classPct(c): number|null`, from the same source as `standingForClass` (lab figures for a lab; null on a holiday or with no figures).

| Message | `tab` |
|---|---|
| Mark, with figures | `{ say: '<c2Short(cls)> <to>%', short: 'Now <to>%', from, to }` |
| Mark, no figures or no class | `{ say: 'Present' }` / `{ say: 'Absent' }` / the status label |
| Mark already in the ERP scan | none: the box explains why the number did not move |
| Mark all ended classes | `{ say: '<n> Present' }` |
| Subject page +1 | as a mark, using that subject's figures |
| Task finished | `{ say: 'Done', sayUntil: 3000 }` |
| Task back on the list | `{ say: 'Back on list', short: 'Back', sayUntil: 3000 }` |

- [ ] **Step 1: Write the tests**

```ts
test('Present: short name and new %, then Undo puts the desk back')  // 'DEMP 69.7%'; cos_attendance equal before and after
test('Absent goes down, with no red')                                // to < from; colours equal the Present ones
test('no figures says Present')                                      // text 'Present'; never matches /NaN|undefined|0\.0%/
test('holiday says Present')
test('no course code in the tab or the spoken message')              // neither contains 'EC303'
test('five quick marks: the last one is showing and Undo takes back only it')
test('task: Done, then Undo brings it back')
test('Undo after changing tab still works')
```

- [ ] **Step 2: Run them.** Expected: fail, the box appears.
- [ ] **Step 3: Implement.** The saved-location line ("On this phone only") is not drawn in the tab; it is still spoken, and More and Settings still show it. Read `from` with `classPct` before saving and `to` after. Use `c2Short(cls)` in place of `cls.code || cls.subject` in both message texts. A toast with a `done:att:` or `done:task:` key replaces a visible `inTab` toast of those kinds instead of queuing; the older mark stays saved and can still be changed on its card.
- [ ] **Step 4: Update older specs** with one helper, `tests/helpers/undo.ts`: `undo(page)` clicks `.cd-say.do` if visible, else `.toast-action`. Change only how Undo is reached, never what is checked after it.
- [ ] **Step 5: Run** `npm run lint`, `npm test`, `npm run test:changed`. Expected: pass.
- [ ] **Step 6: Commit** `Marking a class or finishing a task now answers in the nav bar`

### Task 3: The feel

**Files:** Modify `tab-answer.js`, `app.js` (`rerenderAttendancePages` call in `setAttendance`; `haptic` in the new messages). Test `tests/tab-answers.spec.ts`.

- [ ] **Step 1: Write the tests**

```ts
test('digits roll and land on the exact number')   // textContent is '69.7%' from the first frame (rolling digits are aria-hidden); 2 s later the visible digits match
test('buzz: 8 on tap, 12 on landing, none on landing for Absent')  // record navigator.vibrate calls
test('first three say Tap to undo, then Undo')     // counts this visit only; falls back to Undo when it does not fit at 320 px
test('the card spreads from the finger and leaves nothing behind')  // one .c2-card with that data-row after 700 ms
test('Change on the card works during the spread') // tap at 100 ms opens the sheet
test('reduced motion: no animations run')          // document.getAnimations() empty
```

- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement.** Roll: one clipped column per digit, moved with `transform`, 1.1 s from the start of `say`, then one swell 1 → 1.05 → 1. `spread(render)`: clone the `.c2-card` under the last `pointerdown` (within 1 s), call `render()` exactly once, place the clone behind the new card with `inert` and `pointer-events: none`, animate the new card's `clip-path` circle from the finger over 620 ms, then remove the clone. With no such card, only `render()`.
- [ ] **Step 4: Run** the spec on both projects, then `npm run test:visual`, `npm run test:a11y`. Expected: pass.
- [ ] **Step 5: Look at it.** `npm run ui:shots -- --screen today --desk messy --scale 1` for all four Themes, light and dark. Show the owner before and after photos.
- [ ] **Step 6: Docs.** `docs/ARCHITECTURE.md` (Feedback): the `tab` field, the file, the fallback. `docs/POLISH.md`: messages answer in the open tab; the box is for what cannot fit.
- [ ] **Step 7: Commit** `The number rolls to its new value when you mark a class`, open the draft PR, refresh Linux screenshots, then follow the merge rules in `CLAUDE.md`.

**Owner check before any ship:** on the iQOO 11, ten marks in a row, every tab, the buzz, and one offline start.

---

# PR 2: new version, sync, offline

### Task 4: Things that need an answer

**Files:** Modify `tab-answer.js` (`dot`), `app.js` (`showUpdateAvailableBanner` 3131, `retryToast` 2806, push failure 3401, online/offline 25861, `dismissToast`, More sheet slots 26146). Test `tests/tab-answers.spec.ts`, `tests/sw-update.spec.ts`, `tests/toasts.spec.ts`.

| Message | `tab` | After |
|---|---|---|
| New version | `{ say: 'New version', sayUntil: 4000, hold: 10000 }`, action Switch → `applyUpdateAndReload` | missed: `dot('version', true)` and a "New version · Switch" row in `#more-sheet-slots` |
| Sync fails, with Retry | `{ say: 'Not synced', hold: 60000 }` | missed: `dot('sync', true)`; the sync row already in More explains it |
| Retry tapped | `{ say: 'Syncing…' }` until it resolves | `{ say: 'Synced' }`, or back to `Not synced` |
| Offline / back | `{ say: 'Offline' }` / `{ say: 'Online' }` | none |

The "cloud copy is full" and "desk is too big" failures stay in the box, because they explain what to do. On a laptop a missed version has no dot; it takes over on the next start, as today.

- [ ] **Step 1: Write the tests**

```ts
test('New version: Switch reloads into it')                 // replaces the Refresh path in sw-update.spec.ts; the next-start case is unchanged
test('missed: a dot on More and a row that switches')
test('Switch with no network still opens the app')
test('with the file blocked, the old strip and Refresh still work')  // #update-available-banner
test('during the welcome it waits')                         // welcome-fit.spec.ts behaviour kept
test('Not synced, Retry, Syncing…, Synced')
test('Retry not answered for a minute: dot on More; it clears when sync works')
test('a mark while Retry is held is answered at once')      // the tab says the mark; the dot is on; cos_attendance saved
test('the dot does not hide the Tasks dot, and is spoken')  // More's aria-label becomes 'More, needs a look', then back to 'More'
```

- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement.** `showUpdateAvailableBanner` uses the tab when `window.tabAnswer` exists, else the strip. `missed(t)` closes the toast and turns on the dot. `dismissToast('fail:sync:push')` (already called when a push works) and a `retryToast` that succeeds call `dot('sync', false)`. The version row and dot last until the reload. In `showToast`, an ordinary `tab` message arriving while a failure is held `inTab` calls `missed` on that failure and is shown at once. `retryToast` saves and restores `tab`.
- [ ] **Step 4: Run** `npm run lint`, `npm test`, `npm run test:pwa-smoke`, `npm run test:sync-flows`, the spec on both projects. Expected: pass.
- [ ] **Step 5: Docs and commit** `New versions and sync problems now show in the nav bar`. Open the PR.

---

# PR 3: the rare win and the countdown

### Task 5: Replace the milestone card

**Files:** Modify `app.js` (3024–3125, 12714, 15485, 15548, 18379, 25572, `c2SyncShell` 26195, `desk-date` 17128), `style.css` 6506–6530, `tests/size-ceiling.json`. Test `tests/tab-answers.spec.ts`, `tests/toasts.spec.ts`, `tests/stale-subjects-list.spec.ts`, `tests/verify_syllabus.mjs`, `scripts/ui-council/shoot.mjs:235`.

**Interfaces, produced:** `backOnTarget(was): string` returns `'Back above <target>%'` or `''`; `countdownLine(): string` returns `'7 days to End-Sem'`, `'1 day to …'`, `'… is today'` or `''`, only on days 30, 14, 7, 3, 1 and 0, and never when `holidayHidesCountdown(days)`.

- [ ] **Step 1: Write the tests**

```ts
test('crossing the target turns the whole bar green once')   // win text uses the set target (try 80); a second mark above it does not
test('every tab opens on the first tap during the win')      // at 320, 393, 430
test('win buzz is 14, 60, 24')
test('the box says it too when the tab cannot')               // detail 'Back above 75%'
test('last task: All caught up, then Undo')                  // tab { say: 'All caught up', short: 'All done' }
test('countdown sits above Today, on phone and laptop')      // '7 days to End-Sem · Tue 24 Nov'; absent on day 8; night title unchanged
test('no pop-up card anywhere')                              // .celebrate-card count 0
```

- [ ] **Step 2: Run them.** Expected: fail.
- [ ] **Step 3: Implement**, then delete `drawCelebration`, `whenCelebrationReady`, `releaseWaitingCelebration`, `celebrationBlocked`, `holdCardsOffSheet`, the `card` joining in `announceToast`, their callers and the card's CSS. `showCelebration(icon, title, subtitle)` stays for the Syllabus as `showToast(title, 'done', { detail: subtitle })`.
- [ ] **Step 4: Replace the old card tests** in `toasts.spec.ts` ("celebrations during class", 693–815, and the later card cases) with the ones above. Remove none that check a failure, a queue or Undo.
- [ ] **Step 5: Lower both ceilings** to within 2 lines of the new counts.
- [ ] **Step 6: Run** `npm run lint`, `npm test`, `npm run test:changed`, `npm run test:visual`. Expected: pass.
- [ ] **Step 7: Docs, photos for the owner, commit** `Getting back above your target lights up the whole bar`. Open the PR.

---

# PR 4: the plain box

### Task 6: Fewer messages, one plain box

**Files:** Modify `app.js` (`fillToastEl`, chosen `showToast` calls), `style.css` (`.toast*`). Test `tests/toasts.spec.ts`.

- [ ] **Step 1: List every message** without a `tab`: its words, where it appears, and "keep", "shorten" or "drop because the screen shows …". Show the owner the list with a photo of the new box, light and dark, phone and laptop. **Stop here until they say yes.**
- [ ] **Step 2: Write the tests**

```ts
test('the box has text and at most one action, no timer line')  // no .toast-thread
test('failures keep a 44 px close button')
test('dropped messages: the screen shows the result')           // one check for each dropped message, on the screen named in the list
```

- [ ] **Step 3: Implement** the approved list. A dropped message is still announced to screen readers through `announceToast`.
- [ ] **Step 4: Replace** the thread tests in `toasts.spec.ts` (287–317) with one that reduced motion does not change the time on screen.
- [ ] **Step 5: Run** `npm run lint`, `npm test`, `npm run test:changed`, `npm run test:visual`, `npm run test:a11y`. Expected: pass.
- [ ] **Step 6: Docs and commit** `Fewer pop-up messages, and the ones left are simpler`. Open the PR.
