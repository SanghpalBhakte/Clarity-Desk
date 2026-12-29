# Skip a day: Today names the next day you can miss (2026-12-29)

Status: approved by the owner on 2026-12-29, with one condition: safe keeps and fallbacks, so nothing is removed that can't be added back.
Clickable picture of the calendar: https://claude.ai/artifact/Wj77Vo9X6XvBFsZ2iMzqjk

## Why
The owner does not use Quick check: it is a chat you have to remember, and it mostly repeats other screens. Students decide by day ("can I go home Thursday?"), but the app only answers by class or subject. Days also affect each other: Thursday alone and Friday alone can be fine, and both together not.

## Approaches weighed
- Better chat answers: the student still has to think of a question.
- The calendar behind its own button: useful, but easy to forget, like Quick check.
- Remove Quick check and add nothing: simplest, but the day question stays unanswered.
- **The answer on Today's line, the calendar behind it (picked by the owner).** Today is already opened daily, and the line is already there.

## What the student sees
**Today's line** (now "Overall 76% · can miss 3", not tappable):

| When | The line says |
|---|---|
| A day in the calendar is safe | 76% · Thu is safe to miss (more than 6 days away: Thu 14 Jan) |
| No day is safe | 76% · no safe day yet |
| Overall is under the target | today's words: Overall 71% · below 75% |
| A subject has classes but no attendance saved | today's words: Overall 76% · can miss 3 |

Tapping any of these opens the calendar. A laptop hides this line and shows the attendance panel, so the same words and tap go on the panel's sentence.

**The calendar, "Skip a day?"**: this week and the next two. Each day says OK, or names the subject that would drop. Tap days to cross them off: the other days update, and the top line gives the answer ("Go to Java on Thu. You can miss the rest."). Below it: each subject's % before and after, and what is due on those days. Saturday or Sunday appears only if the timetable has classes then.

**Typing** stays at the bottom. "Going home Thursday and Friday" crosses off both days. "What's due" and "next class" still answer. The Quick check button, its chat and its suggestion buttons are hidden, not deleted (see Safe keeps).

## When a day is safe
- Missing every class left that day keeps each of those subjects, and the overall %, at the student's own target (75% unless changed).
- It assumes the student goes to every other class before then.
- Labs count separately from lectures. Breaks are skipped. Classes already marked or over are not counted again.
- A subject that is already low blocks only the days it meets.
- The line looks from tomorrow on; the calendar also shows what is left of today.
- The line, the calendar and typed answers use one shared calculation, so they cannot disagree.
- Past classes left unmarked make any % less certain. The calendar says how many there are.

## Not changed
Stored data, attendance calculations, marking and backups. Crossed-off days are never saved. No AI, works offline.

## What we give up
With the Quick check button gone, a phone can only reach typing through Today's line. That line is hidden with no attendance saved, during a break, and in self-study. On a laptop, Ctrl+/ still opens it.

## Builder's calls
- The calendar is its own lazy file. The day check stays in `app.js`, because Today needs it on first draw. The old panel code stays for now, so `app.js` may need a small, written raise of its line limit; it comes down when the old code is deleted.
- The tour's Quick check stop points at the line instead. GLOSSARY, ARCHITECTURE and the Today spec (2026-11-20) are updated in the same PR.
- One anonymous count, `skip_day_opened`, shows whether anyone uses it. It never includes days or subjects.

## How we know it works
- Tests first for the day check: several classes of one subject in a day, a lab, a break, a marked class, a custom target, a low subject, missing attendance, two days that only fail together.
- Browser tests at phone and laptop size, offline, light and dark; before and after pictures of Today and the calendar for the owner.
- After the ship: a check on the owner's iQOO 11, then the count after two weeks. If hardly anyone opens the calendar, keep the line and remove the calendar.

## Safe keeps and fallbacks
- **Hidden, not deleted.** Quick check's code, panel and tests stay. One switch in `app.js` brings back its button and today's words on the line. A test runs with the switch both ways, so the way back keeps working.
- **If the day check fails**, the line shows today's words. Today never breaks because of it.
- **If the calendar can't load**, the tap opens the old Quick check instead.
- **Deleting the old code is a separate PR**, only after the two-week count and the owner's yes.
- **Nothing is written.** The calendar only reads. A test compares all saved data before and after using it.
- **Safe with any text.** Subject names, task titles and typed words are escaped before they are shown, and tested with a name that contains code. Nothing typed is saved or sent.

## Undo
Turn the switch back, or revert the PR. No stored data changes, so nothing needs converting.
