# Timetable photos: "Read online" really reads online

Status: approved by the owner 2026-12-25. Photo reading (OCR) is a protected system.

## Problem

A student picks "Read online: more accurate". The phone still reads the photo first, and if that read
passes `deterministicPassesConfidenceGate` (`timetable-ocr.js`: 6+ rows, 3+ days, under 40% doubtful)
the online answer is ignored or never asked for.

Seen on the live site, 2026-12-25, with made-up timetables of 24 classes:

| Picture | Online reader | Saved |
|---|---|---|
| Flat, clear | never asked | 12 classes, wrong times, "Nothing flagged" |
| Tilted, slightly blurred | asked | all 24 |

The rule was chosen to save online reads. `tests/verify_bodytext_retry.mjs` check 8 protects it.

Two more facts found while planning:
- The phone's best reader (`readRuledTimetable`, which follows the table's lines) runs only for "Read on
  this phone". With "Read online", a failed online read falls back to the weaker phone read.
- Phone-only scores on the checked samples today: 42/46, 14/46, 0/40, 43/43. Good or useless,
  depending on the photo, so it can't be the judge of itself.

## Change 1: online first (`extractTimetableFromImage`)

    Read online
      first phone pass (still needed: its text and legends are hints for the online reader)
      offline?              -> best phone read, "check every row"
      ask online, always
        Gemini answered     -> use it
        a backup AI answered-> phone read if it passes the gate and has no clash, else the backup;
                               "check every row" either way
        nothing usable      -> best phone read (now including the ruled-table reader), "check every row"
    Read on this phone      -> unchanged, nothing leaves the phone

The phone's slower retries (Stages A-D) run only when their result is needed.

Why the backup rule: the code's own notes record backup AIs finding 7-11% of classes against 66-98% for
Gemini. More online reads can use up Gemini's free allowance sooner, and a good phone read beats those.

## Change 2: flag impossible rows (the review screen)

Two different classes on the same day at overlapping times, when either has no Lab group, both show
"Check". It flags only: nothing is removed, and Save still works. Classes in different Lab groups (B1, B2) are never flagged.
It reuses the time and Lab group comparison in `previewBreakOverlaps`. It applies to both reading choices.

This is not the dropped October idea (comparing phone text with the AI's): it looks only at the result.

## Not in this change: the renamed subject

"Digital Electronics" becomes "Digital Electronics and Microprocessors" through a built-in list
(`getCanonicalSubjectName`, and a second copy in `normalizeSubjectIdentity`). The same function is used to
match saved classes, tasks and attendance, so changing it could separate a student from their own
history. It needs its own plan with a migration check, together with #559 and #620.

## Tests

1. First, write failing tests: a confident but wrong phone read must still use the online answer; the
   four fallbacks above; "Read on this phone" sends nothing; clash flags, with Lab groups not flagged.
2. Check 8 in `verify_bodytext_retry.mjs` changes on purpose: it asserts the rule being replaced.
3. The two made-up timetables are in the kit as `sample-08_made-up_flat.png` and
   `sample-09_made-up_tilted.png` (no real names). Mon-Sat; 9:00-10:00, 10:00-11:00, 11:15-12:15, 2:00-3:00 (PM); rooms B-201 to B-204 by column.
   Subjects rotate one step a day, starting Monday: Data Structures, Digital Electronics, Operating
   Systems, Maths III. Scored 2026-12-25, three runs each online: flat 5 of 24 before, 24 of 24 after; tilted 24 of 24 both.
4. Accuracy before and after: 4 checked samples + 2 made-up, three runs each, because single runs swing.
   About 36 online reads from the free allowance, spread out. No paid service.
5. `npm run lint`, `npm test`, the photo and review specs at phone and laptop size, `test:changed`.

Done when: the flat picture gives at least 22 of 24 classes on every run answered by Gemini; no sample
averages worse than before; no clash is left unflagged; and scan time is reported before and after.
If a sample gets worse, stop and report instead of merging.

## Risks

- More online reads. The Worker's own limits stay the same: 20 a minute per account, 30 per network for
  guests. Gemini's daily allowance is the real limit, and I don't have its current number.
- Clear photos that were read on the phone alone may take longer, as they now wait for the online answer.
- A clash flag can appear on a correct row when the photo's Lab groups weren't read. It costs one look.

No stored data changes. Undo = revert the PR.

Files: `timetable-ocr.js`, a small part of `app.js` (3 lines left under its ceiling, so the clash check
goes in `timetable-ocr.js` where it can), tests, `docs/ARCHITECTURE.md`.
