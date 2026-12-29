# Polish rules

What "finished" means for any screen a student sees. Approved on the #458 board
(https://claude.ai/artifact/QE4s9HHbu33cvVydbtCugw). Most rules are checked by tests;
the rest are checked by eye on the phone before a ship.

Boards and before/after pictures are shots of the real app with the messy desk
(`npm run ui:shots -- --desk messy`), not hand-drawn pages: a tidy mock hides what real data does.

## The rule for adding things

Anything new on Today must replace or fold something already there, or change the spec
(`docs/superpowers/specs/2026-11-20-today-c2-design.md`) first. Polish wears away one
"small addition" at a time.

## Type and space

- One font: Lexend, for every screen and every Theme.
- Five sizes on a phone: 34 title, 20 smart line, 16 rows, 14 second lines, 12 smallest.
  Today's card adds two of its own: 24 for the class name, 44 for the percentage on its back.
  A laptop adds 38 (title) and 22 (smart line).
- Spacing in steps of 4 and 8. Side gutter 20. Rows at least 58 tall, taps at least 44.
- Numbers line up: percentages and times sit in a fixed column with tabular figures.

## Less text (#454)

- At most 2 lines per row. Task titles may end in "…" on one line; the full title is in the sheet.
- One "see more" per section.
- A number or status word, not a sentence ("76% · can miss 3").
- No year on this year's dates. No course codes. Initials for subjects with no short name.
- Class names never wrap: the full name if it fits one line, else the short name.
- Large titles fit on one line.
- Late never piles up on Today: one line, "3 Late · Look through", under the task rows. On a phone that line also says
  how many more there are; a laptop has room for the late names.
- Nothing shouts. Late is said in words and weight: no warning triangle, no red block. The alert mark is a round one.

## Themes

- A Theme is its colours, its title weight and one "now" detail. Layout is the same in all four.
- Status colours (green, red, the Late icon) never change.
- The accent marks only "now": the class you are in, and in the evening the day still to be marked. Red or pink never means free.
- Words: "Theme" and "Light / Dark / Auto" (GLOSSARY.md).

## Motion

Motion shows that something happened or where something went. It never asks for attention on its own.

- Three speeds: `--motion-fast` (150 ms) for taps and hovers, `--motion-base` (200 ms) for small changes,
  `--motion-slow` (380 ms) for sheets and anything that slides. One curve, `--ease-calm`, unless a rule below names another.
- Transitions name what they animate (colour, border, shadow, transform, opacity), never `all`, so a tap never
  animates layout and older phones stay smooth. The one exception is the open tab growing to answer
  (`tab-answer.js`): one small element, sized to its words.
- A tab tap: the dark pill glides from the old tab to the new one in 280 ms and the icons slide into place
  (`tab-answer.js`; curve `cubic-bezier(.32,.72,0,1)`). On a phone the page arrives as one piece, with no second fade inside it.
- Nothing loops forever except a spinner while something loads. A hint moves a few times and then rests.
- The one bounce is the tab bar tap and ticking a task. Nothing else bounces.
- An answer that lands (the new percentage after Present) swells by 5% once. Absent has no swell and no landing buzz.
- Today's card turns with the finger and settles with some weight, without bouncing. One side shows at a time, never mirrored.
- Reduce Motion: no slides, lifts, turns or loops; changes are instant.
- Checked by `tests/verify_style_tokens.mjs`: no `transition: all`, and loose transition speeds do not grow.

## Answers in the nav bar

- After a tap, the open tab says the result in two or three words ("DEMP 69.7%"), then holds Undo for 8 seconds.
  The box above the bar is only for what does not fit there: failures, reasons, and messages while a sheet is open.
- It never covers another tab, never moves a tab out of reach, and never takes a tap unless it shows Undo.
  One exception: "What's new", for 6 seconds after the student tapped Update.
- One message at a time. The newest tap is answered at once, and Undo always means the newest thing done. No red, no emoji, no course codes.

## Big screens

Filled with information, not wider rows: laptop two columns, PC three. Lines stay under about 70 characters.

## Checks

| Check | Where | Runs in |
|---|---|---|
| Clutter rules on the messy desk (`tests/messy-desk.mjs`) at 360, 393, 412, 1280, 1920, every Theme, Light and Dark at 393 and 1280 | `tests/polish.spec.ts` | `npm run test:visual` (CI) |
| No new raw hex colours or px font sizes outside tokens | `tests/verify_style_tokens.mjs` | `npm test` |
| Contrast and labels in every Theme | `tests/a11y.spec.ts` | `npm run test:a11y` (CI) |
| The app next to the approved board, same state, 5 screens at 393 and 1280 | `tests/board-side-by-side.mjs` (board copy in `docs/board/`) | `npm run board:compare` → `test-results/board-side-by-side/`; attach to UI PRs |
| Clutter rules against the live site | `tests/polish.spec.ts` with `SMOKE_BASE_URL` | `npm run test:smoke`: after `npm run ship`, and daily (`live-check.yml`) |
| Clutter rules on `main`, weekly | `tests/polish.spec.ts` | Sunday `weekly-checks.yml` |

`tests/polish.spec.ts` lists screens that are not calm yet in `PENDING`, each with its ticket.
Those tests are expected to fail; when a ticket makes one pass, the test fails until its
`PENDING` entry is removed. Never add an entry to make a new problem pass.

## By eye, before a ship

On a phone: Today in the morning, in class and in the evening. About 30 seconds. It catches
what tests can't: feel, font rendering, the notification icon.
