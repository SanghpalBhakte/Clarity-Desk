# 0003. The semester question reaches accounts by a console switch, signed-out phones by an update

Date: 2026-12-15 · Status: accepted · PR: #640 (accounts), follow-up PR (signed-out phones)

## Context

Saving a new semester's timetable left last semester's **Marks** counting against subjects that no
longer exist. PR #636 built the "What are you saving?" question and the semester sync, dormant.
Turning it on is risky: it changes stored attendance, and it was never tried on real phones.

## Decision

- Signed-in accounts get the question when `semesterSwitch/{uid}`, or `semesterSwitch/all` for an
  account without its own, is `{on: true}`. Only the Firebase console writes these. Order: the
  owner's account for a day, then 2–3 classmates, then `all`.
- Phones that never signed in cannot read a switch (the rules require sign-in), so they get the
  question only from a later app update, after the account steps went well.

## Options not taken

- **Signed-out phones on with the first ship (PR 640 as first written):** they would get it untested,
  and only another ship could take it back.
- **A public switch document signed-out phones read:** a signed-out phone may never start Firebase,
  and it would add a read for every visitor.

## Consequences

- Rollback for accounts is one console change; for signed-out phones it is a ship.
- A phone that ever signed in (`cos_cloud_signed_in`, `cos_sync_last_pushed` or `cos_signin_seen`)
  stays with its account's switch even when signed out.
- Before `all`: Undo after "New semester started", and restoring a backup onto an empty desk restores it
  directly (no copy in **Past semesters**).
