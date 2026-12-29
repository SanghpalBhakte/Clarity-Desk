# Today C2, shared look and tab bar: design

Status: draft for review (2026-11-20). Stage 3 of 4 (audit → mockup → **spec** → PR plan).
Replaces the visual and Today parts of `2026-11-19-today-glance-and-light-setup-design.md`. That spec's desktop overlap bug and its "visible holes" setup decision still stand.

- Working mockup (the target): https://claude.ai/artifact/EQT3sdLMRaecm4Qu6BX3Zx
- Audit: `2026-11-20-today-c-audit.md`
- Tetsu lamp colour options: https://claude.ai/artifact/JZAxXBiVmbihcmHy4bWEbs

## 1. Understanding

What the user said (2026-11-19 and 2026-11-20):
- Simple, uncongested screens. Calm and minimal, as in mockup C.
- Keep the labelled day strip. It must hold real timetables: no cut names and no hidden classes.
- Apple-like feel: swipes, hold, sheets, large title. Every gesture is tested before it ships.
- The real app must look as polished as the mock on a phone **and** on a laptop.
- Palettes stay subtle, and no two may look alike. Red and pink must never mean "free".
- Short subject names should be smart (Digital Electronics and Microprocessors → DEMP), and students can set their own.
- Scope: Today, the shared look and the tab bar. Onboarding, the other tabs, motion and graphics get their own specs later.

Assumptions (correct me if wrong):
- Lexend replaces Instrument Sans and Bricolage everywhere. It is self-hosted, never loaded from Google Fonts.
- Haptics run on Android only. iOS PWAs cannot vibrate, and the app does not pretend they can.

## 2. Success criteria

1. On a 390 px phone with a timetable of 8 periods, a split batch or a 5:30 PM class, no strip label is cut and no class is missing from the rows.
2. Every action reachable by swipe or hold is also reachable by one tap and by keyboard.
3. Each PR's phone (390×844) and laptop (1280×800) screenshots match the mock's layout, spacing and type. Any differences are listed in the PR.
4. Gesture tests (section 9) pass in CI, and the manual device checklist passes on an Android phone before shipping. iPhone is not required (decided 2026-11-21: no device available); an iPhone report is fixed as an urgent ship. Risk: swipe-vs-scroll feel on iOS is untested; the WebKit run covers layout only.
5. Attendance numbers, backups and existing saved settings behave exactly as before.

## 3. Today, by time of day

One column on phone. Two columns on laptop (section 7). From top to bottom:

| Part | Rule |
|---|---|
| Large title | The greeting with the name ("Good morning, Riya."); after 9 PM "Tomorrow", with the greeting above it in place of the date (#389). The compact bar says "Today". Ask Desk is the only button. On scroll, the title tucks into a slim frosted bar |
| Smart line | One fact plus one suggestion, at most 2 lines at 390 px. It comes from the existing `chooseTodayBanner` priority, so risk, holiday and welcome-back still win |
| Strip | Section 4 |
| Attendance line | "Overall 84%, you can miss 12 more". Below 75% it says "below the 75% rule", and the smart line explains the risk |
| Now card | **In class only.** It is the only card on the screen: name, time, room, progress, the way back (below), and Present / More. Swipe right marks Present, swipe left marks Absent |
| Your day / Rest of today | Class rows (section 5) |
| Due | Task rows, "+N more in Tasks", quick-add box (same bar as Tasks, grows with the text; 2026-12-23) |
| Study links | Not a section: the next class row has one quiet link to its subject's top resource, and the class sheet lists all of them (#391) |
| Foot | Exam countdown line |

Mode differences:
- **Morning:** the next class row is bold, with "In 50 min" and "Can I skip this?" under it. The free gap shows as a row.
- **In class:** the now card replaces that class's row.
- **Evening:** a "Mark all present" button (marigold-type accent) above the rows, which then list all of today's classes. Earlier rows do not fold away.
- **Night:** shows tomorrow's strip and rows, with the first class opened up. Due shows tomorrow's items and late ones (max 2), plus a "Mark today" link if today has unmarked classes.
- **Holiday:** one sentence and "End holiday early". No strip and no attendance.
- **Self-study / exam:** no strip. The exam countdown takes the smart line.
- **No classes today:** "No classes today." Due moves up.
- **New student:** dashed empty strip, then "Add timetable", "Add attendance so far", "Add a deadline" and "See an example day". No setup cards.

## 4. The strip

_Removed from Today on 2026-12-23 (#716, last section). Short names below still apply._

- The span runs from the first class start to the last class end. If the day is shorter than 6 h, it is padded to 6 h. Blocks are drawn to scale with a 2 px gap.
- Overlapping classes (batches not chosen) merge into one striped block labelled "2 labs", or "2 classes" if any of them is not a lab. The rows list each one. The same class saved twice (one lab for two groups) is one plain block with its own name. A class is a lab by its type or name, never by its length.
- Block states:
  - later: filled
  - ended: lighter fill with a 1.5 px outline; never see-through text
  - live: now-card colour
  - present / on duty and absent: keep the ended fill, with a green or red label and a 6 px dot. Status is never a block fill, so it can't be mistaken for a palette's Free colour. Inside the dark now card, the ring and tick use `#5fe0a1` / `#ff8a78`
  - didn't happen: hatched
  - next: 2 px ink ring
- Free gap: the longest gap of 1.5 h or more, in accent-soft, labelled "Free" if it fits.
- Now mark: an accent line with a dot. The line is broken where it crosses a block label.
- Tapping a block scrolls to its row and flashes it once. The strip is `aria-hidden`; the rows carry everything.
- Labels are 12 px, weight 600, with 3 px side padding.

### Label for a block (display only)

The block tries each candidate in order and uses the first that fits **whole** and is not already used by a different subject that day:

1. **The student's own strip name**, if they set one (section 4.1). If it doesn't fit, the block stays plain. No other candidate is tried.
2. The full subject name.
3. The short form from the timetable: the entry's `code` (e.g. "DBMS", "COA"). Course numbers such as "CS302" are skipped here and kept for step 5.
4. If there's no code: the known short form from the existing `CODE_MAP` in `getCanonicalSubjectCode` (DS, DEMP, PBST, COI, DBMS, OS, CN, …), with " Lab" added for a lab of that subject. If it isn't in the map, a short form is made from the name:
   - Drop a last word "Lab" / "Practical(s)" / "Tutorial" (it comes back as " Lab" / " Tut"), and a last roman numeral or digit.
   - Skip the words and, of, the, &, for, in, to, with, on.
   - One word left: keep that word (Library, Maths).
   - Several words left: take initials. Compound words starting with micro, thermo, bio, nano, geo, hydro or aero give two letters (Microprocessors → MP, so Digital Electronics and Microprocessors → DEMP).
   - Try in order: with suffix ("DS Lab"), without suffix ("DS"), and for a numbered subject the letter plus number ("Maths III" → "M3").
5. A course number.
6. Nothing: a plain block.

Never cut a word, never add "…". The same function feeds the smart line ("DS at 9:00 AM").

### 4.1 Setting your own strip name

The class sheet has a row "Name on the strip · DBMS". It shows where the name came from: "From your timetable", "Made from the name" or "Your choice". Tapping the row opens a field (max 10 characters) with Save. Clearing the field goes back to the automatic name.

Stored in a **new key `cos_strip_labels`**: `{ [canonical subject name]: "EVS" }`.
- Why a new key and not `code`: `code` is part of how attendance finds a subject (`(s.code || s.name) === subjectKey`, app.js ~12853). Editing it could split a subject's history.
- The new key is additive and needs no migration. It must be added to `exportData`, the import path and `SIGNIN_BACKUP_KEYS`. Old backups without it restore fine.

## 5. Rows

- **Class row:** time (12-hour AM/PM), name (full, wraps to 2 lines, never cut), optional sub-line (room, or "Batch B, Lab 4"), status in words ("In 50 min", "In class", "Not marked", "Present", "Same time").
  - Rows end at 6 per section, then "+N more today", using the existing `RAIL_MAX_ROWS` idea.
  - Marked earlier classes fold into "N earlier classes, marked" (except in the evening).
- **Task row:** tick (44 px target), name, subject, when ("Tomorrow", "2 days late" in red with an icon).
  - Up to 3 rows, then "+N more in Tasks", then the quick-add line (the existing `handleQuickAdd`).
    While something is typed, a date tile under the line shows the day Add will save (or that Add will ask). It folds the old guess-and-check into the line itself; nothing new sits on Today when the field is empty. In the evening Today's page gets a still, warm corner of the theme accent (no motion).
- Rows are separated by hairlines, never boxed. The minimum row height is 54 px.

## 6. Gestures and sheets (the Apple feel)

| Where | Gesture | Result |
|---|---|---|
| Class row (ended or live, not marked) | Swipe right past 110 px, or flick | Present. Row slides off, then a toast with Undo |
| | Swipe left past 60 px | Holds open at −160 px with **Absent** and **More** |
| Task row | Swipe right | Done, with Undo |
| | Swipe left | Holds open at −80 px with **Move** |
| Now card | Swipe right / left | Present / Absent, with Undo. Underlay words show which |
| Any class row or the now card | Tap or **hold 450 ms** | Class sheet: ring, Mark this class (Present, Absent, Didn't happen, On duty (OD)), Clear mark, Name on the strip. For a later class it shows "Can I skip this?" instead |
| Task row | Tap the name, or hold | Move sheet: Tomorrow, This weekend, Pick a day, Mark done instead |
| Laptop | Right-click a row | Same sheet |

Feel rules:
- The row follows the finger 1:1, with resistance past the limit (×0.25).
- Release animation: 380 ms `cubic-bezier(.23,1,.32,1)`.
- Direction lock after 8 px: vertical scroll never moves a row.
- Only one row is open at a time; touching elsewhere closes it.
- Hold: the row "lifts" (scale .975, tint) for 160 ms, then the sheet opens. Moving more than 8 px cancels the hold.
- A hold never marks anything.
- `-webkit-touch-callout: none` and `touch-action: pan-y` on rows.
- Press feedback within 100–150 ms on every tap target.
- Sheet:
  - Phone: bottom sheet, radius 24, slide 380 ms, scrim, grab handle.
  - Laptop: a 420 px panel from the right.
  - Focus moves into the sheet, Esc closes it, and focus returns to where it was.
- Undo toast for every mark and every task change, 4 s.
- Haptic: 8 ms on mark or done, Android only, and off under Reduce Motion.
- Reduce Motion: no slides or lifts; changes are instant.
- Marks go through `setAttendance` / `markEndedPresent` only. Didn't happen and On duty use the existing #365 statuses (`cancelled`, `od_pending`), so `tallyAttendanceSessions` counts them exactly as today.
- Swipe underlay buttons are `tabindex=-1`. The keyboard and screen reader path is the row button → sheet.

## 7. Shared look

**Type.** Lexend 400/500/600/700, self-hosted woff2. Preloaded in `index.html` and `404.html`, and precached in `sw.js` (bump the cache version). Sizes:

| Use | Size |
|---|---|
| Large title | 34 (laptop 38) |
| Smart line | 20 (laptop 22) |
| Card title | 24 |
| Body / rows | 16 |
| Secondary | 13–15 |
| Strip | 12 |

**Shape.** Now card 22. Strip blocks 10. Sheets 24. Shortcuts 16. Buttons, tab bar and sidebar items are fully round.

**Tokens.** One new token layer, placed **last** in `style.css` and owned by this redesign. Old layers are retired in a later cleanup PR.

**Palettes.** These are the four existing `cos_accent` choices; the stored ids are unchanged. Each sets five things only: page tint, ink, now-card colour, accent and accent-soft. Green, red and amber stay fixed for present, absent and late in every palette.

| Palette | Page | Ink | Now card | Accent / soft | Dark: page, now, accent |
|---|---|---|---|---|---|
| Highlighter (`terracotta`, was Register) | `#f3f1ea` | `#1d2024` | charcoal `#25292f` | marigold `#e9a00c` / `#f7e4b8` | `#0d0e10`, `#1e2126`, `#f2b13a` |
| Old Campus (`rose`, default, was Azuki & Matcha) | `#eef0e4` | `#2e3428` | wine `#683238` | olive `#8a9645` / `#e4ebc8` | `#0e0f0c`, `#2a1d1f`, `#b5c46a` |
| Last Bench (`lavender`, was Ai & Kaki) | `#eaeef2` | `#1d3346` | navy `#223f5d` | persimmon `#d0794f` / `#f6dccd` | `#0b0e12`, `#18263a`, `#f29372` |
| Lo-fi (`apricot`, was Tetsu lamp) | `#e7edeb` | `#1d3433` | iron teal `#1c4a4e` | lamp lilac `#b3a5ee` / `#e6e1fa` | `#0a0f0f`, `#16363a`, `#c3b8f7` |

**Dark mode.**
- `cos_theme` gains the value `auto`, which follows `prefers-color-scheme`.
- New installs default to `auto`. A saved light or dark choice wins.
- The head bootstrap maps unknown values to `auto`.
- `theme-color` meta follows the bar colour of the active palette and mode (no more hard-coded `#17352a`).

**Phone header and tab bar.**
- The topbar is removed on phone. Its parts move: the clock goes; sync status, the theme switch and the avatar move into More (Profile and settings, Appearance, Sync).
- Floating tab bar: 64 px pill, inset 16 px, 24 px above the safe area, frosted.
- Tabs and order are unchanged: Today, Timetable, Subjects, Tasks, More. The active tab shows its label; the dot badge stays on Tasks.
- `data-nav`, `#bnav-more`, `.bnav-dot` and `aria-current` are kept.
- `--nav-h` is updated, so the FAB, More sheet, toasts and content padding move with it.

**Laptop.**
- Floating sidebar: 232 px, radius 24, inset 16. It keeps its sections, the `[` collapse key (`cd_sidebar_collapsed`) and the icon rail at 768–1023 px.
- Today content: two columns (1.15fr / 1fr, gap 64), capped at 980 px, left-aligned beside the sidebar.
- Sheets open as a right-side panel.

## 8. Polish rules (so the app matches the mock)

1. **Density.**
   - At most one card per screen (the now card).
   - Lists are rows with hairlines.
   - No new boxed sections on Today without a spec change.
   - At most 3 tasks and 6 classes before "+N more".
2. **Spacing.**
   - 22 px phone side gutter; 30 px between sections.
   - Row minimum 54 px; tap targets at least 44 px.
3. **One colour accent per palette.** Status colours are never used for decoration.
4. **Parity check on every UI PR.** Screenshot the real app (through `tests/serve.mjs`) at 390×844 and 1280×800 in the PR's states, next to the mock in the same state, and attach both. Any differences are listed and approved, not left unexplained.
5. **Device check before merge** for gesture slices, on an iPhone (installed PWA) and an Android phone in Chrome:
   - swipe right, swipe left then tap, flick
   - hold and release; hold then move (must cancel)
   - scroll a list fast (rows must not slide)
   - Undo
   - rotate
   - 200% text zoom
   - VoiceOver / TalkBack: row → sheet → mark

## 9. Tests

- **Unit (`npm test`):**
  - Label cascade: full / code / known / derived / course number / blank, no repeats, own name wins.
  - `derive`: DEMP, OOP, DS Lab, M3, Library.
  - `cos_strip_labels` included in export, import and sign-in.
  - Theme `auto` bootstrap and unknown values.
- **Gesture tests (Playwright, new `tests/today-gestures.spec`).** These are ported from the mock's script, which passes 17/17 against the mockup today:

  | Check | Expected |
  |---|---|
  | Swipe right | Present |
  | Undo | Not marked |
  | Short swipe left, then Absent | Absent |
  | Vertical drag | No slide |
  | Task swipe right | Done |
  | Task swipe left, then Move | Sheet opens |
  | Esc | Sheet closes |
  | Hold a class | Sheet opens, nothing marked |
  | Hold a task | Move sheet opens |
  | Tap a row | Sheet opens |
  | Edit the strip name | Block shows it |
  | Real touch swipe on the now card (CDP touch events) | Present |
  | Split day | "2 labs" and DEMP |
  | Busy day | No cut or repeated labels |

- **Visual:** refresh the dashboard and holiday snapshots on all 3 OSes (Linux via the workflow).
- **Accessibility:** run the axe check (#316) on Today.
- **PWA:** `npm run test:pwa-smoke`, because fonts and the service worker change.

## 10. Protected systems

| System | Change | Guard |
|---|---|---|
| Attendance | New input paths only (swipe, hold, sheet); the same functions are called | Gesture tests; tally unit tests unchanged |
| `cos_*` storage | New `cos_strip_labels`; `cos_theme` gains `auto` | Additive; backup round-trip test |
| Backup / restore | One new field | Old backup files import cleanly |
| Batch filter / timetable parsing | None. The strip reads `timetableForDisplay` | Split-day test |
| Navigation | New markup, same selectors | Existing nav tests |
| Service worker / offline | Fonts and cache version | pwa-smoke |
| 12-hour AM/PM | Unchanged | Existing format tests |

## 11. Build order (detail goes in the plan)

0. Desktop first-run overlap fix (`style.css` ~8621).
1. Token layer, Lexend, four palettes, `auto` theme.
2. Floating tab bar, phone large title, header items into More, laptop floating sidebar.
3. Strip, label cascade and rows, read-only (tap → sheet).
4. Gestures and sheets: swipe, hold, Undo, haptics. Device checklist is required.
5. Task tools: swipe Done / Move, Move sheet, quick add, "+N more".
6. Mode views: evening, night, holiday, self-study, no classes, new student.
7. "Name on the strip" (`cos_strip_labels`) and backup wiring.
8. Laptop two-column polish and a full parity pass.

Each is its own PR, with its own tests and screenshots.

## 12. Open

- None blocking. Palette names and lilac were chosen on 2026-11-20 (https://claude.ai/artifact/9U5rjGoCWoczzjyNyjuxLK).
- Label cascade note: `CODE_MAP` was not extended (its output keys attendance). Common short forms (EVS, OOP, COA) live in the display-only `STRIP_SHORT_FORMS`; "Name on the strip" covers the rest.

## 13. Grill decisions (2026-11-21)

- **Purpose:** Today tells a student what's happening now and next, lets them mark it in one gesture, and shows what's due, then gets out of the way. Class links and the End-Sem foot stay only because they are quiet.
- **Ship timing:** ship once the grill and the PR walk find nothing blocking.
- **Device bar:** Android only before ship; see success criterion 4.
- **Late work:** the student-facing word is "Late" (see `GLOSSARY.md`). Renaming existing "overdue" copy is its own small PR.
- **Quip:** dropped from Today; the greeting title carries the warmth (small PR after the grill).
- **Section titles:** stay 15 px; closed.
- **Icon set:** its own design task after this ship (sidebar, tab bar and rail together).
- **"overdue" → "Late" copy:** after ship, with the UI/UX PRs.
- **Mark-ended label:** one wording with the count everywhere: "Mark all N present", "Mark the other N present" when some are marked, "I was there" for one (copy PR after ship, with "Late").
- Grill closed 2026-11-21; next is the PR walk (#368-#393).
- **Dev Notes:** this ship shows one combined Dev Note, not the 25 per-PR notes (some contradicted each other). `.devnotes-state.json` was moved past them and one commit carries the student note.

## Calm pass (#460, 2026-11-28)

Approved on the #458 board; checked by `tests/polish.spec.ts` with the messy desk (docs/POLISH.md).
- **Large title on one line:** the greeting, else "Morning, Name.", else "Today" with the short greeting moved into the date line ("Morning, Asha · Tue 24 Nov"). Fitted by `c2SyncShell` on render, resize and font load.
- **One smart line:** a subject under the aim leads it ("UHV is at 64%. Go to the next 11 to get back."); the separate risk banner and its "Not now" are gone. Otherwise unchanged.
- **Class names never wrap:** the full name if it fits one line, else the longest of `stripLabelCandidates` that does (`c2FitNames`; the full name stays in `data-full`).
- **Late is one line above Due:** "3 Late · Look through", with the names on one line under it (2026-12-23: without names, students thought a task had not reached Today), covering every task past its date (Look through: Done / Move, "Mark these N done" with Undo). Due lists the rest; "Why this order?" is gone.
- **Now card:** "In class now · 40 min left" on top; time and room on one line.
- **Overall line:** "76% · Thu is safe to miss", which opens "Skip a day?" (2026-12-29-skip-a-day-design.md); "Overall 76% · can miss 3" when the app can't be sure. On a phone the large attendance panel is hidden (the line says it); laptops keep it.
- **Type scale:** 12, 14, 16, 20, 22, 34 at every width.

## The way back (Dec 2026, replaces the ring on the now card)

JUNO's app now shows a ring and an "attend the next N" count, so the ring stopped being ours. The now card shows dates instead:

- **Under the rule:** "This class is 1 of 4 on your way back to 75%", up to four tiles (today's class, the next ones, and the one that gets you back as "Back"), and "Now 72%. Back above 75% after Monday's 9:15 AM." One class: "This class gets you back to 75%".
- **At or above:** "85% in DBMS · can miss 5". Not back within the next 10 classes: "72% in DBMS · back above 75% takes 12 in a row".
- **Labs** keep the plain line ("72% in DBMS · 26 of 36 classes so far"): their counts can be the lecture's.
- Tapping it, or "Your next DBMS classes" in the class sheet, opens the **way back sheet**: the date you're back, the next 10 classes of that subject from the timetable as dated rows (break days and marked classes left out), the % after each, and Go / Spare / "This one gets you back". Skip / Undo on a row shows what a miss moves ("Skipping 1 class moves your date from Monday 21 Dec to Monday 28 Dec"). Nothing is saved; skips reset when the sheet closes.
- Math: `wayBackPlan` in app.js, from the exact counts, rounded down like everything else. Checked by `tests/verify_way_back.mjs`.

## The card with two sides (#716, 2026-12-23; replaces the strip, the now card and swipe-to-mark on it)

Approved on the board https://claude.ai/artifact/KPZi3PDRzM2S9u8aTaNSpk. One card leads Today: the front is for doing, the back is for knowing.

- **Which class:** the one you are in, else the next one, else (classes over) the day itself. At night, tomorrow's first class.
- **Front:** in class: time left, name, time and room, Present / Absent / More. Before class: "Can I skip this?" and the first study link. Classes over: how many are marked, one button for the rest, "One by one".
- **Back:** the percentage and counts, one line on what going or skipping does (tap for the dates), and the subject's nearest task. Classes over: the next class day.
- **Nothing urgent is only on the back**, and another class always starts on the front.
- **Turning:** a sideways swipe or the button. Under half way it falls back; past half way, or a flick, it goes over. A swipe on the card never marks anything (class rows still swipe to mark).
- **One question:** when a class ended unmarked and there is a class on or next, the line under the title asks "Went to UHV?" with Yes and No. Otherwise the line stays only when the card does not already say it.
- **On a phone** the day is the card, the class after it and one line that opens the rest; tasks are the next one due and one line. Free time straight after the card's class stays in sight. A laptop keeps full lists.
- **Parked:** woven patterns on the back, and Lens. Maybe for an event; not basics.
