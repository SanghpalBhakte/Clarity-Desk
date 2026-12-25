# Reading class lengths from the table's lines (2026-12-25)

Status: **approved in chat on 2026-12-25** · Follows #722 (Read online always reads online)

## Why

Gemini reads the names in a timetable photo well but often cuts a two-hour class to one hour. The app
already used the table's printed lines to fix that, but gave up on tilted, glary or sideways tables, and
sample-02 lost 12 of its 46 class hours in most reads.

## Goals and non-goals

- Two-hour classes get their full length on ordinary phone photos.
- Never make a right answer wrong: with any doubt, keep Gemini's answer and tell the student.
- Not here: better reading of the names, "Read on this phone" (next PR), the "Digital Electronics" rename.

## Approaches

| Approach | Trade-off |
|---|---|
| Ask the AI twice and compare | Doubles use of the free daily limit; both reads make the same mistake |
| Loosen the old line check | Fixes some photos, widens the wrong classes on others |
| **Score every way the answer fits the lines, change only with proof** (picked) | More code, but no wrong hours in any real test photo |

## Rules

1. Straighten the boxes by themselves: neighbours are level, boxes above each other line up. Each box is
   paired with its closest neighbour only.
2. Split a box where a divider still shows for 80% of its height, or where all writing is on one side.
3. Accept a fit scoring at least 0.70 and 0.03 above any other.
4. Change something only with proof: two printed day names (read on the phone) that agree, or break
   columns exactly where the printed times leave a gap with no day name against it.
5. Classes only ever get longer, within their own box. Two subjects in one box are marked Check.
6. No proof: Gemini's cells stay, and the review says "Some table lines were hard to see."
7. A light page on a dark screen (a photo opened in a chat app) is cropped to the page first, but only when
   what is cut off is nearly black. A shadow over half the page stays in.
8. A box that lost the line to the row above is not read a second time when Gemini already has that class.

## Result

18 online reads (six test pictures, three each) found every class: sample-02 went from 34-40 of 46 class hours
to 46, sample-03 from 35-43 of 43 to 43, the other four stayed complete. On 36 tilted, angled and small copies
no class hour came out wrong.

## Known limits

- Heavy glare over the lines still means no repair, only the message.
- A table where every class is one hour off cannot be noticed.
- A photo taken from far to one side may not be repaired (sample-02 is not).
