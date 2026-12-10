# 0002. A Class shares its timetable through a link, not a shared directory

Date: 2026-12-10 · Status: accepted (spec waiting for approval) · Spec: `docs/superpowers/specs/2026-12-10-timetable-link.md`

## Context

Photo reading online runs on one free Gemini key with a fixed daily allowance for the whole project.
Every student in a **Class** has the same timetable, but each one scans it, so a class of 60 uses 60
requests where 1 would do. We want one scan per Class.

## Decision

The timetable travels inside a **Timetable link** (`#tt=`, compressed). One student sends it to the
class group; the rest open it and get the normal scan review, then the normal save.

## Options not taken

- **A class directory in Firestore** (find your class by college, branch, year and division): this needs a new
  shared collection, rules that let strangers read and write it, and sign-in. Anyone could upload a
  wrong or joke timetable for a whole class, so it would need moderation. It also breaks "Firebase is
  optional".
- **Timetables bundled in `data.js` by the owner each semester:** only covers classes the owner knows,
  and goes stale.

## Consequences

- No server, no rules change, no new stored key. Works signed out and offline.
- Spreading depends on students sending the link. The post-scan toast asks at the moment it matters most.
- A link from a saved timetable may hold only the sender's lab group's labs (scan save and Declutter
  drop the others). The link lists its groups and the review warns a receiver whose group is missing.
- On iPhone, Safari and the home-screen app keep separate storage, so the paste screen also accepts the link.

## Later

If the usage counts show many receivers opening links that lack their group's labs, keep a full class
copy of the timetable in a new key so any share is complete. That is a stored-shape change and needs its
own `DESK_DATASETS` row and review.
