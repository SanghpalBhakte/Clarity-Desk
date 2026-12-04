# Fixes from the Gemini live-site report (2026-12-05)

An outside model (Gemini, in Antigravity) tested the live site. Its findings were checked against the code
and the docs, and the decisions below were agreed in a grilling session. Unchecked findings are
reproduced on the messy desk before they become work; any that don't happen again are dropped.

## In this PR (checked in code)

| # | Finding | Decision |
|---|---|---|
| 1 | "Can I skip this?" still shows go/skip for a class already marked | A later class that is marked shows its mark (the Mark list with the tick), not the go/skip figures. Display only; the attendance maths and history don't change. |
| 2 | Weekly Review says "0 tasks" after a task was ticked today | A task gets `doneOn` (the day it was marked Done). The Review counts Done tasks by `doneOn`; older tasks without it count by their due date. Additive field: backups, sync and older versions are unaffected. |
| 3 | The Review's "on target at 100%" sits next to an at-risk overall figure | The line reads "100% this week · 4 marked · 71% overall". The week's numbers no longer drive skip advice. |
| 4 | "DBMS assignment by Dec 15. Also OS viva on Monday." becomes one EXAM row | A message splits into sentences when two or more carry their own date; each sentence gets its own kind. Rows still go through the review list before saving. |
| 5 | The collapsed sidebar's icons have no names | Each nav item gets `aria-label` (same as its tooltip). |
| 6 | An empty "Add deadline" on the welcome screen does nothing | It shows the usual note under the field (`fieldError`). |
| 7 | The class and task sheets have no visible close | A ✕ (44 px) at the top right; focus still starts on the first action. |
| 8 | `theme-color` in the manifest differs from the page | Manifest `theme_color`/`background_color` = `#0d0e10` (Highlighter, Dark). |
| 9 | Words | GLOSSARY: Done, Portal counts, Weekly Review, Subject Hub, This phone. The Review says "3 tasks Done". |

## Elsewhere

- Laptop items (Daily briefing in the laptop sidebar, "On this phone" / "More menu" text on laptop with a
  "this phone" / "this computer" helper, Settings headings under the ← button): checklist on #476.
- Phone look items (double select arrows, Tasks badge over its label, + button over "+ Add topics",
  toast position, drawer sliver, missing "·" between room and teacher, cut-off placeholders, red Danger
  zone): reproduce on the messy desk, then checklist on #454.
- Tasks quick-add Enter opening the full form, and a typed Quick check getting no reply: reproduce,
  then a ticket if real.
- One Lighthouse accessibility pass after this ships. PWABuilder and the device-install list are covered by #499.
- No ADR: `doneOn` is an optional, easily undone field.
