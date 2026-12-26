# Settings home: design

Approved by the owner on 2026-12-26 ("Okay, go ahead"), with one change: the Theme pictures say DSA, not DEMP.
Picture to build from: https://claude.ai/artifact/GXGFLEx9Dhh7NSVQ1GU6SM (source, on the owner's Mac only: `Claude outputs/2026-12-26-settings-ideas/index.html`).

## Why

Settings is about 8 phone screens of open boxes: 22 fields, 25 buttons, 839 words. A student opens it to change one thing and leave.

**Success:** a student can turn off class reminders, change their attendance line and make a backup without asking for help.

**Not goals:** new settings, new stored data, an original-looking screen. This is a tidy-up; the design is frozen.

## Approaches

1. **Every field stays on the page; one section is shown at a time (picked).** Saving works as it does now, and field ids stay.
2. Draw only the open section, in the shared class sheet. Rejected: `saveSettings()` reads every field on each save, and a missing one saves as blank or as its default. Changing a reminder could wipe a name and an exam date.
3. Move Settings into its own lazy file. Rejected for now: it adds a file to the offline list, the ship script and several tests, with no gain for students. The rewrite removes more lines than it adds.

## The home

Title "Settings", then a dark card, then seven rows. It fits an 800 px tall phone without scrolling.

**Card:** name, then "CSE, SE · Roll no. 42" (only the parts that are filled in), and Edit. Under that, one line on where the desk is saved:

| State | Line | Button |
|---|---|---|
| Two desks to choose from | the existing `deskConflictLineHTML(true)` | none |
| Signed in | the existing sync text ("Synced · 2 min ago", "Sync paused") | none |
| Not signed in, never backed up | "Only on this phone" ("this computer" on a laptop) | Back up |
| Not signed in, backed up | "Backed up 20 December 2026" (`formatDate`) | Back up |
| No name yet | the name reads "Add your name" | as above |

**Rows:** icon, name, current choice, small arrow.

| Row | Key | Current choice |
|---|---|---|
| Reminders | `reminders` | Calm / Balanced / Off / Custom. "Blocked" when the browser blocks notifications, "Not on yet" when permission was never given |
| Attendance | `attendance` | "Above 75%" |
| Exams and holidays | `exams` | "On holiday", else "End-Sem, 7 days" (0 days: "End-Sem, today"), else empty when no date is set or it has passed |
| Look | `look` | Theme name |
| Subjects | `subjects` | number of subjects, empty when none |
| Data and privacy | `data` | "Signed in", "Backed up" or "No backup" |
| Help and what's new | `help` | empty |

The eighth section, You (`profile`), opens from Edit on the card.

## Where every setting goes

| Section | Holds, top to bottom |
|---|---|
| You | `s-name`, `s-roll`, `s-batch`, `s-branch`, `s-year`, `s-college`, `nc-wa-url`, `nc-wa-title`, `s-self-study` |
| Reminders | permission line and button (only when not granted), presets, `np-class-reminders`, `np-task-upcoming`, `np-task-overdue`, `np-attendance-alerts`, `np-ongoing-nudges`, `np-nudge-time`, `np-mark-reminder`, `np-summary-time`, reminders when the app is closed (Turn on / Turn off / Make sure they arrive), Send a test |
| Attendance | `s-att-target` with − and +, "3 of 6 subjects are above this now", a line for each subject (`.s-aim-subj`), your aim (`s-aim-*`), starting counts, old marks (`attUnmatchedMarksHTML`) |
| Exams and holidays | `s-exam-label`, `s-exam-date`, holiday (plan, change, end early, cancel) |
| Look | four Theme pictures, Light / Dark / Auto |
| Subjects | open Timetable, tidy subjects, undo the last tidy, Past semesters, Clear timetable |
| Data and privacy | account (sign in with Google or email, sign out, status, cloud size, undo a sync, desk choice), Back up, Restore, last backup, damaged copies, `s-photo-reading`, `s-usage`, what is stored, Clear my tasks |
| Help and what's new | Report a problem, What's new, tour |

## Opening a section

- **Up to 767 px:** a sheet from the bottom, like the class sheet, with Done.
- **768 to 1279 px:** the same sheet as a 420 px panel on the right.
- **1280 px and up:** list on the left, the open section on the right, Reminders open at first. This replaces the small picture of Today (#479).
- Pop-ups opened from a section (holiday, starting counts, restore) and messages with Undo appear above it.
- The phone's back button leaves Settings, as it does with the app's other sheets today. Changing that touches navigation, which is protected.
