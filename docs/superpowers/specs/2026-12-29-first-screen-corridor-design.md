# First screen: the corridor shows before it asks (2026-12-29)

Approved by the owner on 2026-12-29 (plan, then the pictures of the three doors).

## Why
The old welcome never said what the app is, and its main button asked a stranger to type homework. A new student should see something useful before being given a task.

## Approaches weighed
- Tidy the old welcome: still a form.
- The reel corridor as it was: pretty, but does not say what the app does.
- **Each door answers a question students ask (picked).** Which room is next? Can I skip this one? What's due?
- An attendance calculator first: opens with questions, like every rival.
- A filled example Today: example data can be mistaken for real.

## What it does
- Three doors, two taps, nothing to type. "Open the app" is on every door; only the last door asks for a timetable.
- "An example day" is always written on it, so nobody reads "You can miss 3" as their own number.
- Saving a timetable turns the doors into the student's own rooms (already built for reel links).
- Today's empty desk asks once for the timetable; the deadline box below it stays. "See an example day" opens the corridor again.
- The old welcome is the safety net and still holds Log in. Reel links keep their photo-first version.

## Not changed
Who counts as new, stored data, backups, attendance, and the photo review.

## Left for later
A new link picture (`og-image.png`), and the same payoff for a classmate who saves from a Timetable link.

## Undo
`checkOnboarding()` opens `showWelcome`. Pointing it back at `showOnboardingModal` brings the old welcome back.
