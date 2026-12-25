# "Is this your week?": the timetable photo review

**Status:** approved by the owner 2026-12-26 from pictures 1 to 3 ("good go with best recommended"). Plan: PR 3 in `docs/superpowers/plans/2026-12-25-photo-reading-gaps.md`.

## Why

A student scans a timetable and has to decide whether the phone read it right. The old review answered with a title in our words, a yellow box, a drop-down and twenty small forms. It never showed the thing they know by heart: their week. The first try at saying "this day is missing" added more words to that screen, and the owner sent it back.

## What the student sees

1. **Which lab group are you in?** Only when the sheet has lab groups and the phone doesn't know theirs. The same rows as a classmate's link.
2. **Is this your week?** The whole week as a small grid. Filled = sure, outlined = check. A weekday with nothing says "None found". A shifted table shows as wrong times at the side.
3. **Is this right?** Under the week, one unsure class at a time, beside that piece of their own photo. *Yes* fills it in. *Fix it* opens it.
4. **Add to my desk.** Works with checks left, as today. *See all 20 classes* is the quiet way to everything.

Others: *Fix it* (subject, start, end; the rest under *More details*), *all classes* (one line each), and one screen per reason a photo can't be read, with a piece of the photo and the button that helps.

## Approaches

| | Trade-off | |
|---|---|---|
| **A. The week, then one check at a time** | One new drawing to maintain. A lost day, a shifted table and a doubtful class all show in one look | **Chosen** |
| B. The photo with a box moving over it | Shows the photo, not what will be saved; a lost day stays hidden | Rejected |
| C. Day by day, "Is this your Monday?" | Six screens for a timetable that was read well | Rejected |

## Rules

- Gone for good: the ten-column table, the yellow box, the lab batch drop-down, "We found lab groups…", rows opening as big forms, "Confirm & Save Schedule".
- One list and one form for every width. Laptops get two columns only when there is something to check.
- Reading and drawing live in `timetable-ocr.js`. `app.js` keeps the rows, the checks and saving.
- The photo piece stays in memory, is never saved or sent, and goes when the review closes.
- Nothing is saved before "Add to my desk". Every save check stays: missing name, unreadable time, end before start, a break inside a class, the semester question, "Replace your saved timetable?".

## Calls I made while writing this down

- The check shows the end time too ("Monday, 3:00 to 6:00 PM"), because *Yes* confirms it.
- A break inside a class can't be saved, so its check offers *Remove it*, not *Yes*. A class with no name offers *Add the name*.
- *Yes* on two classes at once holds only while those two stay as they are.
- The semester question gets its own screen after "Add to my desk", so there is still one question at a time.
- The X on *Fix it* and *all classes* goes back one screen. Before, it threw the scan away.
- A student whose group isn't on a one-group sheet gets a short list of the other groups. With more groups, *Not sure* adds them all and Today asks.
- No photo piece when the phone found no table lines, or for Read online. The check then has only the name and time.

Decided while building it, mostly from putting the real pictures through the app:

- Tapping a block in the week opens that class. Several classes at once open the list at that day.
- A break inside a class outlines the class instead of being drawn over its name.
- Typing a name settles a class. Changing only its time or day does not, so it is asked about once more.
- The buttons take no taps for a quarter of a second after *Yes*, so a double tap answers one class.
- One *Yes* answers both classes of a clashing pair.
- The same break on three days or more is the sheet's own break, so it is not asked about (one weak photo went from 26 questions to 14). A break seen on one or two days still is. Breaks under half an hour are asked about but not drawn: they were slivers.
- The piece is cut from the photo as it was taken, close up on the writing and on its own paper colour. The reader's high-contrast copy showed grey blocks that aren't on the paper.
- A weak photo with only breaks in it goes to "Too small to read". There is no class to check.
