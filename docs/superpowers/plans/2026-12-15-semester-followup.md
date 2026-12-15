# Semester follow-up: clear the risks before the switch goes on

Date: 2026-12-15 · Status: waiting for Sanghpal's approval · Follows PR #640 · ADR: `docs/adr/0003-semester-question-rollout.md`

One PR, one ship, **before** `semesterSwitch/<owner uid>` goes on. Nothing here reaches a student until
their switch is on: every part below only runs where `semesterLocal()` is true.

Protected systems touched: `cos_*` storage (attendance, semester), backup/restore. No storage key is
renamed and no stored shape changes: every write goes through the existing `termTransaction` journal,
and **Past semesters** entries use the existing `termArchive` shape.

## 1. Undo after "New semester started"

Problem (fact): after "A timetable for a new semester" there is no way back. The toast has no Undo and
**Past semesters** is read-only, so a wrong pick mid-semester drops **Your count** to zero.

Change:
- `termStart` already reads every `termKeys` value before writing (in `termTransaction`). Keep that
  `before` copy in memory and return it.
- The save toast in `commitExtractedTimetable` becomes `showUndoToast('New semester started · …', undo)`
  when a semester was started. `showUndoToast` already refuses once the semester has changed again.
- Undo = `termTransaction(before)` (all `termKeys` back to exactly what they were, including the old
  timetable), then `enqueueSemester()` so the account's other devices get it, then re-render.
- Memory only: a reload ends the Undo, the same as every other Undo toast.

Tests: a unit check (start, then undo: every `termKeys` value is byte-for-byte what it was before, and
`termMeta()` is the old one), plus a browser check (scan save → pick new semester → Undo → old marks
back on Today).

## 2. A backup restored onto an empty desk restores directly

Problem (fact): `prepareSemesterImport` (`app.js:503`) files any backup without a `semester` field
(every backup from v346) in **Past semesters** and then asks "Keep your current desk…", also on a
phone with nothing on it.

Change: in that condition, drop `|| !data.semester` **only when the desk is empty** (no `termMeta()`,
`!termOccupied()`, no tasks, no Vault resources). Such a restore then takes the normal path below it:
the backup becomes the desk, nothing goes to **Past semesters**, no prompt. A desk with anything on it
behaves exactly as today.

Tests: v346 backup (`tests/golden/` desk) onto an empty phone with the flow on → desk equals the
backup, `termMeta().history` empty, no confirm. The same backup onto a desk with marks → unchanged
behaviour (copy in **Past semesters**, prompt). Existing `live-switch.mjs` L7 still passes.

## 3. Settings: "These are from last semester → Move to Past semesters"

Problem: a student who already saved this semester's timetable has last semester's **Marks**, and
maybe an old **ERP scan**, still counting. Settings asks them to assign each "old mark" to a subject,
which is the wrong fix for marks from last semester.

Change, under "N old marks need a subject" (`attUnmatchedMarksHTML`), only where `semesterLocal()`:
- A button "From last semester? Move to Past semesters". It opens a small sheet:
  "When did this semester start?" (date field, pre-filled with the day after the newest unmatched
  mark), a one-line count of what moves ("41 marks, 1 ERP scan"), and "Move" / "Cancel".
- `termSplit(startDate)`, a new function beside `termStart` that reuses its parts:
  - Moves to one `termArchive('Past semester', …)` entry: `attendance` and `markSubjects` dates before
    `startDate`; `attendanceBaseline` entries whose `figuresUpTo` is before `startDate`.
  - Keeps: the timetable, the group, marks and scans on or after `startDate`.
  - Writes through `termTransaction`, then `enqueueSemester()`.
- Toast with Undo (the same pattern as part 1).

Two open questions for approval (my recommendation first):
- **Manual adjustments** (`attendanceLive`) have no date. Recommended: leave them where they are and say
  so in the sheet ("Manual adjustments stay"), because moving them could remove this semester's.
- **An ERP scan with no `figuresUpTo`** (saved before that field existed). Recommended: it moves, since
  it is older than the field, so older than this semester.

Tests: unit checks for the split (a mark on each side of the date, a scan on each side, a scan with no
date, manual adjustments untouched, Undo exact), and a browser check that the button only shows with the
flow on.

## 4. Anonymous usage counts

Existing `trackUsage` (anonymous counts, no account data), one line each:
- `semester_choice` with `new` or `update` when a timetable save answers the question.
- `semester_restore_archived` when a restore lands in **Past semesters** (after part 2 that means a desk
  that had something on it).
- `semester_split` and `semester_undo` (which Undo: `start` or `split`).

## 5. Tests for what was never tested (risk, not features)

- **App update with unsent marks:** load the v346 app (jsDelivr pin from `main` before #640) on
  `tests/serve.mjs`, sign in to the emulator, mark a class offline, then load this branch's app in the
  same browser storage with the switch on. Expected: the mark reaches the account, nothing lost.
- **Phone signed out for a long time:** storage with `cos_cloud_signed_in` false, an old
  `cos_sync_last_pushed`, marks from last semester; the switch is turned on, then sign-in. Expected: old
  sync until the switch is read, then the move; no mark lost; the question shows at the next save.
- Both as `tests/semester-migration/*.mjs` emulator scripts, in the same style as `live-switch.mjs`.

## 6. Docs in the same PR

`GLOSSARY.md` (**New semester**, **Past semesters**, already written), ADR 0003 (already written),
`docs/ARCHITECTURE.md` (Undo, `termSplit`, the empty-desk restore rule, the new events).

## Verification

`npm run lint && npm test`; the browser specs touched; `npm run test:visual` (new Settings button and
sheet); the emulator suites `rules-test`, `live-switch`, `two-clients` (S8 is a known flake on `main`);
`node tests/verify_semester_local.mjs`; `npm run ui:shots -- --screen settings --desk messy` for the
button and sheet at phone and laptop size.

## Rollout after this ships

Owner's account for a day (phone test: also try Undo and the Settings move) → 2–3 classmates for a
day → `semesterSwitch/all` → a small PR turning on phones that never signed in (`deviceOnly`, as in
007c40e) a day later. Rollback: the console switch; signed-out phones need a ship.

## Found while building (approved 2026-12-15, option A)

A phone whose desk differed from the account when its switch turned on stopped at "Check your
semester… Keep separate" and then synced neither way. Built: one round of the old sync first
(catch-up), then the move; if the move still cannot go ahead, the phone stays on the old sync for
the visit. Emulator L9–L11. Separate, older problem: with the switch off, marks
made while signed out are replaced by the account's copy on sign-in: they set no waiting flag, so
the whole attendance field is taken from the account (shown on the emulator 2026-12-15).
Fixed here too (owner's request, 2026-12-15): a change made while signed out is saved as waiting
for the account the phone last synced with (`noteSignedOutChange`), so signing back in keeps and sends it.
