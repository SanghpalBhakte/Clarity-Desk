# The tab answers: messages in the nav bar

Date: 2026-12-25 · Status: approved 2026-12-25
Board: https://claude.ai/artifact/EqWoi5fgF4a9gRTFfv2cgP
Replaces the look of the slips in `2026-11-11-feedback-voice-design.md` for the common messages. Its words, order and safety rules stay.

## Why

Marking a class, finishing a task and getting a new version are the moments students meet most. Today each one drops the same box onto the screen as every other app. The box covers content, is read as clutter, and leaves before the number in it means anything.

The open tab now answers instead. It says one short thing where the thumb already is, holds one action, then goes back to its name.

## Goals

- A student sees the result of a tap without looking for it, and can undo it without hurrying.
- Nothing is added to the screen. No box for the common messages.
- One quiet moment of satisfaction per mark. One bigger moment, rarely.
- It belongs to Clarity Desk, in every Theme.

## Not in this work

- Sync logic, stored data, `cos_*` keys, attendance sums, the timetable reader.
- Sounds, confetti, streaks.
- New messages. This only changes how existing ones appear.

## It has failed if

- a tab ever needs a second tap, opens the wrong page, or cannot be reached;
- a tap meant for a tab undoes something;
- a failure can be missed for good;
- it gets annoying by the tenth mark of the day.

## What the student sees

| Moment | The open tab says | Then |
|---|---|---|
| Mark Present | short name + new %, digits roll up | Undo, 8 s |
| Mark Absent | the same, rolling down; no landing buzz, no red | Undo, 8 s |
| Finish a task | Done | Undo, 8 s |
| Overall climbs back over the target (rare) | the whole bar turns the app's green: "Back above 75%" (the student's own target) | Undo, 8 s |
| New version | New version | Switch, 10 s; a dot and a row in More until it switches |
| Sync fails | Not synced | Retry |
| Offline | Offline | back to the tab name |

**A mark, second by second.** Tap: 8 ms buzz, and the change spreads from the finger (620 ms). 0.6 s: the tab grows and the other tabs dim to 40%. 1.0 s: the digits roll for 1.1 s and land with a 12 ms buzz and one soft swell. 4 s: it shrinks to Undo, with a shade filling as the time goes. 12 s: back to "Today". The first three times it reads "Tap to undo" where that fits.

**If it is missed.** The class card keeps "Change". Finished tasks stay under Done. A waiting version keeps its dot on More and still takes over on the next start, as today. Retry holds for a minute; the dot on More is there for as long as sync is failing (2026-12-26: the dot follows the facts, not whether the message was missed); Settings keeps showing the sync problem.

**Exam countdown.** It takes the greeting line above "Today" ("7 days to End-Sem · Tue 24 Nov") instead of the pop-up card.

**Laptop.** The open page's name in the side menu does the same, in ink, with no pill.

## Longer messages

Of 120 fixed messages, 38 are over 40 characters and do not belong in a tab.

1. If the screen already shows the result, drop the message.
2. Otherwise it goes in one plain box: text and at most one action, no timer line. Failures keep a way to close them.

The same box takes over whenever the tab cannot: a sheet or the More sheet is open, the student is typing, the word does not fit (long names, very large text), or the side menu is folded to icons.

## Rules that protect the nav bar

1. The five real buttons and their `onclick` are never changed, moved in the page or wrapped.
2. The message is one extra element over the open tab. While it talks it lets every tap through. It takes taps only while it holds an action.
3. An action ignores taps for 350 ms after it appears and 450 ms after a tab change, so a double tap cannot undo.
4. With no message showing, the bar is exactly the bar of today.
5. If the message code fails to load or breaks, navigation carries on and the plain box is used.
6. It follows the open tab by watching which tab is current. It must not watch the classes it sets itself: the trial froze the app that way.
7. It measures the other tabs at their resting size, not mid-shrink: the trial pushed tabs out of the bar that way.

Kept from the 2026-11-11 design: one message at a time and two waiting; failures jump the queue and are not repeated; an Undo steps aside and returns with its time left; keyboard focus and a hidden page pause the clock; each message is announced once; reduced motion means instant changes and no rolling.

## Ways to build it

- **A. A separate file that `showToast` hands short messages to (picked).** Every existing call keeps working, and the plain box is always there underneath. Cost: one new file for offline use, and one small hook in `app.js`.
- **B. Restyle today's box only.** Safest, but it stays a box over the content, which is the complaint.
- **C. Rebuild the nav bar with messages built in.** Cleanest to read later, but it touches navigation everywhere for no gain a student would notice.

Why A: it is the only one where a bug in a message cannot become a bug in the nav bar.

## How it fits the app

- New `tab-answer.js`, loaded once Today has drawn. It must join the offline list in `sw.js` and the file lists in `scripts/ship.mjs` and `tests/verify_hosting_files.mjs`. **Protected system:** if it is left out of one list, messages fall back to the box offline.
- `showToast` gains one optional field, `tab: { say, short, from, to, win }`. Calls without it use the box.
- `app.js` has 2 lines left under its ceiling. Room comes from the celebration pop-up this replaces. If that is not enough, raise the ceiling with a written reason.
- `#toast-container`, `.toast` and its action classes, and the update banner's id and "Refresh" button are pinned by tests. Keep the hooks; update the tests only where the approved wording changes.
- Attendance replies use the short subject name, never the course code (today `cls.code` comes first).
- Update `docs/ARCHITECTURE.md` (Feedback) and `docs/POLISH.md` in the same work.

## Order of work

1. `tab-answer.js` with attendance and tasks, plus the nav bar tests.
2. New version, sync and offline.
3. The rare win, and the countdown line.
4. The plain box, and dropping messages the screen already shows.

Each step is its own PR and can ship alone.

## Checked before building

A throwaway trial of the mechanism ran on the real nav bar, 2026-12-25: 50 checks, all passing after three fixes (rules 6 and 7, and a leftover letter on laptop). It covered four Themes in light and dark (lowest text contrast 5.5:1), seven widths from 320 to 767 px, every tab from every tab in every phase, More, typing, rotation, large text, keyboard, reduced motion, 182 fast random taps with none missed, and the bar being identical afterwards.

Not covered by the trial: the rolling digits, the spread from the finger, buzzes, the queue, the new version / sync / offline messages, a screen reader, iPhone Safari, and a real phone.

## Tests to add

- The trial's checks as a permanent spec, at phone and laptop size.
- Offline: the new file loads with no network.
- With the new file blocked: tabs work and the box appears.
- Existing toast, update, More, welcome and layout specs stay green.
- By hand on the owner's phone before shipping: feel, buzz, ten marks in a row.

## Left to the builder

How the digits roll, how the bar's colours are named in CSS, and the exact split of the queue between the two files.
