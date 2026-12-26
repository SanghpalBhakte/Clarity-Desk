# Photo reading: gaps and plan

> **For agentic workers:** REQUIRED SUB-SKILL: use superpowers:executing-plans, one PR at a time, in one session (the PRs are small and each builds on the last). Steps use `- [ ]`.

**Status:** approved by the owner 2026-12-25 (PR 1 first, one part at a time, plus the 6 online reads). PR 1 merged 2026-12-26 (#726). PR 2 built 2026-12-26. All 6 online reads used (results under "Better testing"). PR 3 approved 2026-12-26 with a new design (see PR 3).

**Built and measured on the twelve pictures [M]** (the tables further down are the prototype's numbers):

| | Before | PR 1 | PR 2 |
|---|---|---|---|
| Right + untidy, of 565 hours | 149 + 46 | 290 + 36 | 314 + 42 |
| Wrong but Ready | 25 | 5 | 0 |
| Right but marked Check | 23 | 63 | 76 |

**Goal:** a student's timetable photo becomes a correct timetable with little fixing, and no wrong class ever says "Ready".

**Architecture:** the phone reader already finds the table's boxes and reads most of their text. This plan improves what happens after that: splitting a box into classes, choosing between the phone's two reads, and telling the student what could not be read. All new logic goes in `timetable-ocr.js` or `scanners.js`.

**Tech stack:** vanilla JS, Tesseract.js 5 (already used), Node test scripts, Playwright. No new dependency.

**Spec:** the owner's brief of 2026-12-25 (this chat). Its limits are copied below.

Labels: **[M]** measured here, **[S]** from a source, **[C]** read in the code but not tested, **[G]** a guess.

## Global constraints

- Free tiers only. Offline first, vanilla JS, no build step.
- "Read on this phone" sends nothing anywhere.
- `app.js` is at its ceiling (26,332 lines). It may change in place, not grow.
- Scan results always go through the review screen. Stored shapes and `cos_*` keys stay as they are.
- `normalizeSubjectIdentity` is not changed: it also tidies saved attendance.
- Renaming "Digital Electronics" is separate (#559, #620).
- No online test read without the owner's yes. Real photos and the practice pictures are never committed.

## How it was measured

- Twelve pictures, 565 class hours: six main (`m-01, 02, 03, 07, 08, 09`) and six from other colleges (`p-07` to `p-12`).
- The kit's own score is too kind: it accepts "DSA 6103CR" as "DSA", never looks at "Check", and ignores rooms, teachers and lab groups. So a stricter count was used:
  - **right**: correct class, day, time and a clean name
  - **untidy**: correct class, but a room, initials or a lost word in the name
  - **wrong but Ready**: a wrong row the student is told is fine. This is the number that matters most.
- Prototypes were throwaway code replaying the text already read from the saved pictures. Today's result was reproduced exactly on 12 of 12 pictures first.
- An early prototype script ran three times outside the command sandbox, because its name matched a rule meant for the project's tests. Two later runs were blocked. Everything after that ran as plain sandboxed scripts on saved data.

## Where the class hours go (phone reading) [M]

| Step | Hours lost | Where |
|---|---|---|
| Finding the page, straightening | 0 seen | Few real camera photos in the set, so this is weak evidence |
| Finding the boxes | 0 seen on its own | |
| **Splitting a box into classes, rooms and teachers** | **132** | p-07, p-11, p-12, m-08, m-09, m-03 |
| Reading the text | 64, plus most of 42 spread over five pictures | p-08 is unreadable; the 42 are mostly m-02 and m-03 |
| Page layout (days across the top; six departments on one sheet) | 99 | p-09 (55, its text is also poor), p-10 (44) |
| Cleaning names | 37 untidy that can be fixed, 7 that stay untidy, 2 numerals | p-07, p-11, p-12, m-03 |
| **Keeping the worse of two reads** | **33** | m-02 |
| Already right | 149 | |
| **Total** | **565** | |

Deciding what to mark "Check" loses no hours, but it lets **25 wrong rows say Ready**.

**My first explanation was wrong.** I expected the table-lines reader to be failing on the clean prints. It runs on them and reads them well (p-11: median confidence 92 of 100). The loss comes after the reading.

## Gap table

| # | Gap | Proven cause | Cost | How likely | Warning today? |
|---|---|---|---|---|---|
| 1 | Lab boxes with several groups become one class | `parseRuledCellText` only understands "SUB - A2 (XYZ)", groups A-D, teacher in brackets. Any other shape is flattened [M] | 132 h | High: the owner's, PCCOE's and Nirma's sheets all put several lab groups in one box [G for students overall] | Partly: 25 wrong rows say Ready |
| 2 | Room or initials stuck in the name | Same parser, then the review's own clean-up [M] | 46 h untidy, 32 rows Ready | High [G] | Mostly no |
| 3 | The better read is thrown away | `bestPhoneRead` keeps the first read when neither passes the quality check. On m-02 the lines read had 25+8 hours against 2+2 [M] | About 30 h, 3 wrong Ready rows | Medium: weaker phone photos [G] | Partly |
| 4 | Small print misread (Maths Ill, COl) | Capital I, l and 1 look alike [M] | 2 h alone; also splits one subject into several names | High on small print [G] | Some |
| 5 | Text too small or soft | p-08 is 1049 x 1319 px, median confidence 31, 89% of boxes under 60 [M] | 64 h | High: forwarded photos [G] | No. The photo check passed **all 12** pictures |
| 6 | Days across the top | Not supported, and its text is also poor (median 53). Swapping rows and columns alone would not fix it [M] | 55 h | Low to medium [G] | Only a poor result |
| 7 | Several departments on one sheet | Not supported; day names are sideways [M] | 44 h | Low [G] | 2 wrong rows say Ready |
| 8 | Online: a whole day missing | Nothing compares the days. A deleted Thursday gave no note and at most 1 marked row on 4 of 4 pictures [M] | 0 of 54 saved reads lost a day [M] | Low | **None** |
| 9 | Online: every class an hour late, or two days swapped | Same test, 4 of 4 not noticed as such; 0 to 3 rows marked [M] | Not seen in saved reads | Low | **None** |
| 10 | Online reading of other colleges' sheets | Never tested: no saved online answer exists for p-07 to p-12 [M] | Unknown | High | Unknown |
| 11 | "Read on this phone" with no internet | `sw.js` saves scripts only when it can see a 200 answer; the reader's script tag does not allow that, so it relies on the browser's own cache [C] | Whole scan | Medium [G] | An error message |
| 12 | Testing on a real phone | Speed, memory and camera photos were never measured | Unknown | Certain | - |

Online reading itself is strong on the six main pictures: all 18 real answers found 100% of the class hours [M], though m-03 also gained two EC hours that are not on the sheet each time. Three more saved reads had no answer and used the phone's read with a warning.

## What was compared

| Idea | Result | Decision |
|---|---|---|
| Better use of the text Tesseract already gives | 195 to 358 right or untidy hours, wrong Ready rows 25 to 0 [M] | **Build** (PR 1, 2) |
| Small modern reader (PP-OCRv5 mobile, English) | Same boxes, same splitting, 11 pictures: 273+30 against Tesseract's 313+45, with 7 wrong Ready rows against 1. Better on m-03 (31 against 20+4) and p-08 (6 against 0), worse on clean prints. My line cutting was rough, so it could do better [M]. About 10 MB to download against about 4.5 MB today [M]. Apache-2.0 [S: huggingface.co/PaddlePaddle/en_PP-OCRv5_mobile_rec_onnx]. 22-29 ms a line on this Mac; phone speed unknown | Not now |
| Reading the PDF's own text | Nirma 43+13 of 56, the same as its picture after splitting. PCCOE 47+6 of 64, worse than its picture (55+5). The other two PDFs are scans with no usable text [M]. pdf.js adds 387 KB or more [M], Apache-2.0 [S] | Not now; a one-line hint instead |
| Warning before reading (blur, glare, tilt) | Today's check stayed silent on p-08. How sure the reader was **after** reading separates the pictures: p-08 31 and p-09 53, all others 76 or more [M] | Warn after reading (PR 3) |
| A better request to Gemini | It already asks for a per-day double check and for doubts, and is at 100% on our pictures. There is nothing to improve until gap 10 is tested | Test first |
| Faster fixing on the review screen | Already there: grouped by day, tap to edit, Ready/Check, "Name looks right", joined-name note, clash marks, add and remove. Missing: any note about an empty day or shifted times | PR 3 |
| Google's free limit | Not published for this model; it is per project, so all students share it. The owner can see it in AI Studio [S: aistudio.google.com/docs/rate-limits] | Owner checks |

## What to build

Scores are right + untidy hours of 565, then wrong rows that say Ready. All [M] on the prototype.

| | Today | After PR 1 | After PR 2 |
|---|---|---|---|
| Right + untidy | 149 + 46 | 289 + 39 | 313 + 45 |
| **Wrong but Ready** | **25** | **5** | **0** |
| Untidy but Ready | 32 | 15 | 15 |
| Right but marked Check (extra tapping) | 23 | 59 | 72 |
| m-01 of 46 | 42 | 43 | 43 |
| m-02 of 46 | 2+2 | 2+2 | 26+8 |
| m-03 of 43 | 16+6 | 20+4 | 20+4 |
| m-07 of 43 | 43 | 43 | 43 |
| m-08, m-09 of 24 | 20, 18 | 24, 24 | 24, 24 |
| p-07 of 64 | 0+16 | 55+5 | 55+5 |
| p-11, p-12 of 56 | 4+12, 4+10 | 43+13, 35+15 | 43+13, 35+15 |
| p-08, p-09, p-10 | 0 | 0 | 0 |

**These are flattering:** the rules were written while looking at the same pictures. As a fairer check, 17 other Nirma class timetables were read from a PDF. Names with a room, lab group or second class stuck inside fell from 340 to 13, and those marked Ready from 233 to 0. The first version left 187, because it only knew groups A to F. That led to the rule "learn the group letters from the table", so these 17 are no longer fully unseen either. Expect real photos to score lower.

### PR 1: Lab groups read on this phone become separate classes

**Student notices:** a lab box with B1, B2 and B3 shows three labs, each with its own group, room and teacher. Subject names lose the stuck-on room. Doubtful ones say Check.

**Files:** `timetable-ocr.js`; `tests/verify_ocr_test_kit.mjs`; new `tests/helpers/scan-score.mjs`; new `tests/verify_ruled_cell_split.mjs` (run by `npm test`); `tests/scan-review.spec.ts`; `docs/ARCHITECTURE.md`.

**Produces (in `timetable-ocr.js`):**
- `learnCellShape(cells) -> { groupLetters, roomLine, middleRoom, teacherLine }`
- `splitRuledCell(text, faculty, shape) -> [{ subject, batches, room, teacher, guessed }]`, replacing the direct calls to `parseRuledCellText`
- `tidyRuledNames(schedule)` and `nameLooksJoined(name) -> boolean`

**Rules, in order:**
1. "SUB - A2 (XYZ)" goes through today's code, unchanged.
2. Group letters are A-D, plus any letter with two or more numbers together in one box, in at least two boxes (G1, G2, G3).
3. Two or more lines with a group: one class per such line. A line without a group continues the class above.
4. "Bl" or "Al" becomes B1 or A1 only beside B2/B3 or A2/A3.
5. Several rooms with names between them: separate classes, all Check.
6. Break words written downwards are not classes.
7. Maths ll / Ill / lI: the longest reading wins, always Check. A rare spelling beside a common one takes the common one, always Check.
8. A name that still holds a room, a group or more than seven words is never Ready.

**Tests first:**
- [ ] Add the strict score to the kit: right, untidy, wrong but Ready, plus group, room and teacher matches. Its totals for today must equal the "Today" column above.
- [ ] `verify_ruled_cell_split.mjs`, with made-up text (no real names):
  - `"Maths II D1 W101 AB\nPhysics D2 A107 CD\nStatistics D3 A104 EF"` gives three classes, with groups D1, D2, D3, rooms W101, A107, A104 and teachers AB, CD, EF.
  - The same with G1-G3 splits when two boxes show it, and does not when only one does.
  - `"DS - A2 (XYZ)"` gives exactly today's output.
  - `"Bl: DSAL (MP) 6218\nB2: MAL (DF) 6104"` gives B1 and B2.
  - `"Robotics W101 Drones W102"` gives two classes, both `guessed`.
  - `"L\nU\nN\nC\nH"` gives none.
  - `"Maths ll"`, `"Maths Ill"` and `"Maths II"` in one table become one name, all `guessed`.
  - `nameLooksJoined("Maths II Physics L3")` is true; `nameLooksJoined("Data Structures")` is false.
- [ ] `scan-review.spec.ts`: rows with G1, G2 and a lecture; choosing G2 and saving leaves the G2 lab and the lecture on Today. Phone and laptop size.
- [ ] Run them and see them fail. Build. Then run `npm run lint`, `npm test`, both kits, and `npm run test:changed`.
- [ ] Set floors for all 12 pictures just under the new scores, and 0 for wrong but Ready where the result is 0. The practice kit has no floors today, so it always passes.

**Could get worse:** more right rows say Check (23 to 59), so more tapping. "ED & Workshop" still loses its last word, because the review's shared clean-up removes it. An unseen format could be split wrongly.
**Stop if:** any main picture loses a right hour, wrong-but-Ready is above 5, or the held-aside photos (below) show more wrong Ready rows than today.

`Why:` it recovers the most hours, needs no download and adds no reading time.

### PR 2: Keep the better of the phone's two reads

**Student notices:** a weaker photo gives most of the week, with every row marked Check, instead of a few wrong rows.

**Files:** `timetable-ocr.js` (`bestPhoneRead`); `tests/verify_bodytext_retry.mjs`; kit floors.

**Approach:** when neither read passes `deterministicPassesConfidenceGate`, use the lines read if it covers three or more days and has more believable classes. Whichever is kept, every row says Check.

"Believable" means sure, not junk, and not at the same time as another class. Without the last part the rule fails on the picture it was written for: on m-02 the wrong first read has 14 sure rows and the good lines read 7, but only 4 of the 14 do not clash [M].

- [x] Tests first: neither passes and lines is better, so lines is used and all rows are Check; neither passes and lines covers two days, so the first read stays and all rows are Check; one passes, so today's behaviour is unchanged.
- [x] Build, run both kits, raise the m-02 floor (now 32 hours and 0 wrong but Ready; p-10 is 0 wrong but Ready too).

**Could get worse:** a poor read shows more rows to check. It also becomes the fallback when Read online gets no answer.
**Stop if:** wrong but Ready is above 0 on the 12 pictures, or any picture loses hours.

### PR 3: Say plainly what could not be read

The first pictures (extra lines in the old review) were sent back on 2026-12-26: they brought back clutter that had been removed. The replacement is `docs/superpowers/specs/2026-12-26-photo-review-design.md`, approved the same day.

**Files:** `timetable-ocr.js` (why a read failed, each row's piece of the photo, every review screen); `app.js` (rows, checks, saving; about 280 lines of the old review go); `style.css`; `tests/verify_unread_photo.mjs`, `tests/scan-review.spec.ts`, `tests/timetable-link.spec.ts` and the specs that press the old button names.

**Evidence:**
- How sure the reader was (median) is under 60 on p-08 and p-09 and 76 or more on the other ten [M]. p-10 is caught by its layout: the same departments come round under every day [M].
- An empty weekday would show for any dropped Monday to Friday (60 of 60) and on none of the 12 real timetables [M]. A dropped Saturday is not flagged.
- Finding an hour's shift automatically caught only 2 of 12, so the week shows its times instead [M].

- [x] Why a read failed: `phoneReadProblem`, tests first, no message on the nine readable pictures.
- [x] Each row carries the place it was read from; two joined hours keep both; nothing of it is saved.
- [x] Week drawing: times, lost day, several labs at once, short and long classes, no cut names.
- [x] Ask, week with checks, fix, all classes, semester question; the old review comes out.
- [x] Can't-read and weak-read screens.
- [x] Specs, docs, line limits, both kits.
- [x] `npm run test:visual`, Linux screenshots.

**Seen on the way, not done here:** on pictures 01 and 02 the reader's local contrast step turns plain paper beside a word into a dark block, and those are the cells it misreads ("DEMP" became "Moe"). Worth its own small change with both kits.

**Could get worse:** a student with a free weekday reads "None found" there. It asks nothing and never blocks saving.
**Stop if:** a message appears on any of the nine readable pictures, or a class that needs a check looks filled in.

### PR 4: Attendance rows the phone isn't sure of say Check

See the next section. Build it last, after at least three real attendance screenshots exist: the evidence so far is four invented pictures.

**Files:** `scanners.js` (`reconstructAttendanceTableFromGrid`, `flagAttendanceScanRows`); `tests/verify_attendance_scan_row_reconstruction.mjs`; attendance kit floors.

**Approach:** run the existing row check on the phone's table rows too, and mark any row whose name is not a subject ("Attended of classes") or whose numbers disagree with the printed percentage. No numbers are changed, and attendance calculations are not touched.

- [ ] Tests first: "Attended of classes" is Check; 31 of 38 with 81.6% is not marked; 31 of 38 with 61.6% is Check.

**Scores:** unmarked rows on the dark cards picture 5 of 7 to 0 expected [G]; unmarked on sample-03 7 of 8, target to be set after checking whether those numbers are right.
**Could get worse:** more rows to check. **Stop if:** a JUNO card or a real screenshot that reads correctly today becomes mostly Check.

## Attendance and syllabus scans

**Attendance shares the weakness.** Phone reading of the four practice pictures [M]:

| Picture | Courses found | Numbers right | Extra rows | Marked Check |
|---|---|---|---|---|
| 01 bordered table | 43% | 29% | 4 | 7 of 7 |
| 02 photo of a screen | 0% | 0% | 0 | - |
| 03 conducted/attended | 14% | 14% | 7 | **1 of 8** |
| 04 dark app cards | 0% | 0% | 7 | **2 of 7** |

- All four show PASS, because their floors are 0%.
- On 03 most rows count as extra because the course code was misread (22AIT501 as 22AI1T501). I did not check whether their numbers were right.
- The row check runs on online reads and JUNO cards, not on the phone's table rows [C].
- The review does tell students to check every number against the photo.

**Syllabus is less risky.** A photo becomes plain lines that the student edits before saving, with no days, times or counts to get wrong. A PDF needs Read online; otherwise the app says to use a photo or screenshot [C]. There is no scored syllabus set, so its accuracy is unknown. No work proposed.

## Better testing

**On the iQOO 11, before the ship that carries PR 1** (the owner moved this from before the merge, 2026-12-26)**.** Connect it by USB and use Chrome's port forwarding to open the test copy (`node tests/serve.mjs`) on the phone. This is a normal Chrome feature that I have not tried here [G]. If it doesn't work, check right after the ship.
1. Scan three real photos with Read on this phone. Note seconds taken, rows wrong but Ready, and whether the tab reloads.
2. Scan once, turn on aeroplane mode, close and reopen the app, and scan again. This settles gap 11. If it fails, fix it as its own bug.
3. The iQOO 11 is a fast phone. Borrow one mid-range Android for the same check, or the speed there stays unknown.

**New pictures (10).** Cover names and roll numbers. Keep them out of git.
- One noticeboard sheet four ways: straight, from the side, under tube-light glare, in dim light
- A photo of a laptop screen
- A photo forwarded on WhatsApp
- A screenshot of a PDF
- Three sheets from other colleges, one with days across the top

**Hold four aside.** Draw them by lot. Only their totals are printed, once per PR, and nobody opens their row details until PR 2 is merged. If they do clearly worse than the other six, the rules fit our pictures rather than students' pictures.

**Online reads to approve: 6.** Practice pictures 07, 08, 09, 10, 11 and 12, once each, with no repeats. They are other colleges' public timetables. Normally that is 6 requests; if a Gemini model is busy the app tries its backups, so it can be more. Use the timetable kit alone with `--proxy` and `--save`, because `npm run test:practice-kit:ai` would also send four attendance pictures.
- 90% or more of the hours and no wrong Ready rows: PR 3 may suggest Read online for that kind of sheet.
- Less: PR 3 does not suggest it, and the online gap gets its own plan.
- PR 1 and PR 2 do not depend on these reads.

**Results, 2026-12-25 [M].** Right or untidy hours, then wrong but Ready. The six scans made 9 requests, because the app looks again at boxes the AI skipped.

| Picture | Online | This phone (PR 1) |
|---|---|---|
| p-07 clean print | 58 of 64, 0 | 58, 0 |
| p-08 tilted photo | 60 of 64, 2 | 0, 0 |
| p-09 days across the top | 33 of 55, 4 | 0, 0 |
| p-10 six departments | 12 of 44, 1 | 0, 2 |
| p-11 clean print | 45 of 56, 5 | 56, 0 |
| p-12 WhatsApp copy | 40 of 56, 6 | 52, 0 |

Only p-07 meets the rule, so PR 3 does not suggest Read online and the online gap gets its own plan. The worst fault: a short name is filled out by guess and says Ready ("Cont. India" became "Constitution of India", and the sheet never prints the full name). Two-hour labs were also cut to one hour.

**Online fixes, 2026-12-26 [M].** Approved by the owner: names filled in by guess, and labs cut short. The same 6 saved answers read again, no new online reads. Right + untidy hours, then wrong but Ready:

| Picture | Before | After |
|---|---|---|
| p-07 | 48+10, 0 | 48+10, 0 |
| p-08 | 50+10, 2 | 50+10, 0 |
| p-09 | 33+0, 4 | 33+0, 2 |
| p-10 | 12+0, 1 | 12+0, 1 |
| p-11 | 28+17, 5 | 33+17, 0 |
| p-12 | 27+13, 6 | 31+13, 2 |

- A full name that does not fit the printed short name is replaced by the printed one (`printedOrFullName`). Initials, "Maths", "Stats" and "Engg" keep the full name.
- A one-period lab says Check when most labs on the sheet are longer (`doubtShortLabs`); its time is not changed. Tutorials are left alone.
- One "Cont. India" on p-12 now has the right name but still sits at the wrong hour, so it still counts as wrong but Ready.
- The rules were drawn from these same pictures, so expect less on real photos.

## What not to do

| Idea | Why not |
|---|---|
| Add the small modern reader now | About 10 MB more, and worse on clean prints in this test. Look again after PR 2 as a second opinion on unsure boxes |
| Read PDFs directly | No better than a screenshot, and two of four PDFs held only a scan |
| Days-across-the-top layout | One picture, and its text is too poor to test the idea |
| A department picker for shared sheets | One picture; cropping does the same job |
| Turn a wrong hour back automatically | Caught only 2 of 12 in the test |
| Read the day names again to spot a lost day | Caught 18 of 66; the empty-weekday note is simpler and catches more |
| Compare phone and AI names, compare AI times with header times, save answers per photo, a Gemini time limit | Dropped earlier; no new evidence |
| Loosen the quality check so more reads pass | Lets wrong rows say Ready |
| Change the shared name clean-up | It also touches saved attendance |

## What will still fail

| Photo | What the app should say |
|---|---|
| Small or soft photo (p-08) | Too small or blurry. Take it closer, or screenshot the original |
| Days across the top (p-09), several departments (p-10) | This phone can't read this layout yet. Crop to your class, or add classes yourself |
| Worn or handwritten sheets, strong glare | The same "too small or blurry" message, if confidence is low. Not tested |
| Very small print (parts of m-02, m-03, p-12) | Rows marked Check, some missing. The review shows what was found |
| Whole table an hour off | The review shows first and last class times; the student has to notice |
| Two days swapped | Nothing notices. Rare in saved reads |

After PR 2, 209 of 565 hours are still not read on this phone: 163 on p-08, p-09 and p-10, and 46 spread over m-01, m-02, m-03, p-07 and p-12.

## Review focus

- A theory class whose name ends in a letter and number ("Unit B2") must not be split as a lab group. Test in PR 1.
- A room that looks like a group (room "C4") must not become one. Test in PR 1.
- A student whose lab group is not in the scan still sees every lecture. Test in PR 1.
- Cancel during a long read still stops it. Existing behaviour; recheck in PR 2.
- A timetable with a real free weekday must save without extra steps. Test in PR 3.
